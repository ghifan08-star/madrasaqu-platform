// ========================================================================
// Transport Repository
// Multi-Tenant PostgREST (Supabase) + In-Memory Fallback Data Access Layer
// Complete Persistence for Vehicles, Drivers, Routes, Stops, Assignments & Trips
// ========================================================================

import crypto from 'crypto';
import {
  Vehicle,
  VehicleDriverAssignment,
  TransportRoute,
  TransportRouteStop,
  StudentTransportAssignment,
  TransportTrip,
  VehicleLocationHistory,
  TransportDashboardStats,
  TransportCapacityReportItem,
  User,
  Location,
  AcademicSession,
  MaintenanceStatus,
  TransportDriverProfile,
} from '../types/index.js';
import {
  getDatabaseClient,
  getMemoryDbClient,
  getSupabaseClient,
  isPostgresDatabaseActive,
  isSupabaseDatabaseActive,
  PostgresDatabaseClient,
} from '../db/client.js';

export interface VehicleFilters {
  locationId?: string;
  status?: string;
  vehicleType?: string;
  search?: string;
}

export interface RouteFilters {
  locationId?: string;
  status?: string;
  search?: string;
}

export interface AssignmentFilters {
  academicSessionId?: string;
  locationId?: string;
  routeId?: string;
  vehicleId?: string;
  status?: string;
  search?: string;
}

export interface TripFilters {
  locationId?: string;
  tripDate?: string;
  routeId?: string;
  vehicleId?: string;
  driverUserId?: string;
  status?: string;
}

export class TransportRepository {
  private mem = getMemoryDbClient();

  private get pg(): PostgresDatabaseClient | null {
    if (isPostgresDatabaseActive()) {
      const client = getDatabaseClient();
      if (client instanceof PostgresDatabaseClient) return client;
    }
    return null;
  }

  private async pgHydrateVehicleRows(schoolId: string, rows: Vehicle[]): Promise<Vehicle[]> {
    if (rows.length === 0 || !this.pg) return [];
    const vehicleIds = rows.map(r => r.id);
    const [locRes, driverAssignRes, routeRes, countRes] = await Promise.all([
      this.pg.query<Location>('SELECT * FROM locations WHERE school_id = $1 AND deleted_at IS NULL', [schoolId]),
      this.pg.query<VehicleDriverAssignment & { driver: User }>(
        `SELECT vda.*,
           TO_CHAR(vda.license_expiry, 'YYYY-MM-DD') AS license_expiry,
           TO_CHAR(vda.start_date, 'YYYY-MM-DD') AS start_date,
           TO_CHAR(vda.end_date, 'YYYY-MM-DD') AS end_date,
           (to_jsonb(u) - 'password_hash') AS driver
         FROM vehicle_driver_assignments vda
         LEFT JOIN users u ON u.id = vda.driver_user_id
         WHERE vda.school_id = $1 AND vda.vehicle_id = ANY($2::uuid[]) AND vda.status = 'ACTIVE' AND vda.deleted_at IS NULL`,
        [schoolId, vehicleIds]
      ),
      this.pg.query<TransportRoute>(
        `SELECT * FROM transport_routes WHERE school_id = $1 AND assigned_vehicle_id = ANY($2::uuid[]) AND status = 'ACTIVE' AND deleted_at IS NULL`,
        [schoolId, vehicleIds]
      ),
      this.pg.query<{ vehicle_id: string | null; route_id: string; cnt: string }>(
        `SELECT sta.vehicle_id, sta.route_id, COUNT(*)::text AS cnt
         FROM student_transport_assignments sta
         WHERE sta.school_id = $1 AND sta.status = 'ACTIVE' AND sta.deleted_at IS NULL
         GROUP BY sta.vehicle_id, sta.route_id`,
        [schoolId]
      ),
    ]);
    const locMap = new Map(locRes.rows.map(l => [l.id, l]));
    const drvMap = new Map(driverAssignRes.rows.map(d => [d.vehicle_id, d]));
    const rteMap = new Map(routeRes.rows.map(r => [r.assigned_vehicle_id!, r]));

    return rows.map(v => {
      const drvAssign = drvMap.get(v.id);
      const currentRoute = rteMap.get(v.id);
      let assignedCount = 0;
      for (const c of countRes.rows) {
        if (c.vehicle_id === v.id || (currentRoute && c.route_id === currentRoute.id)) {
          assignedCount += Number(c.cnt || 0);
        }
      }
      const capacity = v.capacity || 0;
      const availableSeats = Math.max(0, capacity - assignedCount);
      const utilizationPct = capacity > 0 ? Math.round((assignedCount / capacity) * 100) : 0;
      return {
        ...v,
        location: v.location_id ? locMap.get(v.location_id) : undefined,
        current_driver: drvAssign?.driver || undefined,
        current_driver_assignment: drvAssign,
        current_route: currentRoute,
        assigned_student_count: assignedCount,
        available_seats: availableSeats,
        utilization_percentage: utilizationPct,
        maintenance_status: this.computeMaintenanceStatus(v.next_service_due),
      };
    });
  }

  private async pgHydrateRouteRows(schoolId: string, rows: TransportRoute[]): Promise<TransportRoute[]> {
    if (rows.length === 0 || !this.pg) return [];
    const routeIds = rows.map(r => r.id);
    const [locRes, vehRes, drvRes, stopsRes, cntRes] = await Promise.all([
      this.pg.query<Location>('SELECT * FROM locations WHERE school_id = $1 AND deleted_at IS NULL', [schoolId]),
      this.pg.query<Vehicle>('SELECT * FROM vehicles WHERE school_id = $1 AND deleted_at IS NULL', [schoolId]),
      this.pg.query<User>('SELECT * FROM users WHERE school_id = $1 AND deleted_at IS NULL', [schoolId]),
      this.pg.query<TransportRouteStop>(
        `SELECT * FROM transport_route_stops WHERE school_id = $1 AND route_id = ANY($2::uuid[]) AND deleted_at IS NULL ORDER BY sequence_number ASC`,
        [schoolId, routeIds]
      ),
      this.pg.query<{ route_id: string; cnt: string }>(
        `SELECT route_id, COUNT(*)::text AS cnt FROM student_transport_assignments WHERE school_id = $1 AND route_id = ANY($2::uuid[]) AND status = 'ACTIVE' AND deleted_at IS NULL GROUP BY route_id`,
        [schoolId, routeIds]
      ),
    ]);
    const locMap = new Map(locRes.rows.map(l => [l.id, l]));
    const vehMap = new Map(vehRes.rows.map(v => [v.id, v]));
    const drvMap = new Map(drvRes.rows.map(u => { const { password_hash, ...safe } = u as any; return [u.id, safe as User]; }));
    const stopsByRoute = new Map<string, TransportRouteStop[]>();
    for (const st of stopsRes.rows) {
      const arr = stopsByRoute.get(st.route_id) || [];
      arr.push(st);
      stopsByRoute.set(st.route_id, arr);
    }
    const cntMap = new Map(cntRes.rows.map(c => [c.route_id, Number(c.cnt || 0)]));

    return rows.map(r => {
      const assignedVehicle = r.assigned_vehicle_id ? vehMap.get(r.assigned_vehicle_id) : undefined;
      const stops = stopsByRoute.get(r.id) || [];
      const assignedCount = cntMap.get(r.id) || 0;
      const capacity = assignedVehicle?.capacity || 0;
      const availableSeats = Math.max(0, capacity - assignedCount);
      const utilizationPct = capacity > 0 ? Math.round((assignedCount / capacity) * 100) : 0;
      return {
        ...r,
        location: r.location_id ? locMap.get(r.location_id) : undefined,
        assigned_vehicle: assignedVehicle ? { ...assignedVehicle, assigned_student_count: assignedCount, available_seats: availableSeats } : undefined,
        primary_driver: r.primary_driver_user_id ? drvMap.get(r.primary_driver_user_id) : undefined,
        stops,
        stops_count: stops.length,
        assigned_student_count: assignedCount,
        capacity,
        available_seats: availableSeats,
        utilization_percentage: utilizationPct,
      };
    });
  }

  // Helper for computing maintenance status based on next_service_due date
  public computeMaintenanceStatus(nextServiceDue?: string | null): MaintenanceStatus {
    if (!nextServiceDue) return 'OK';
    const due = new Date(nextServiceDue).getTime();
    const now = new Date().getTime();
    const diffDays = (due - now) / (1000 * 3600 * 24);

    if (diffDays < 0) return 'OVERDUE';
    if (diffDays <= 7) return 'DUE';
    if (diffDays <= 30) return 'DUE_SOON';
    return 'OK';
  }

  // ======================================================================
  // 1. Vehicles Master
  // ======================================================================

  async findVehicles(
    schoolId: string,
    filters?: VehicleFilters,
    limit: number = 50,
    offset: number = 0
  ): Promise<{ data: Vehicle[]; total: number }> {
    if (this.pg) {
      let where = 'WHERE school_id = $1 AND deleted_at IS NULL';
      const params: any[] = [schoolId];
      if (filters?.locationId) {
        params.push(filters.locationId);
        where += ` AND location_id = $${params.length}`;
      }
      if (filters?.status) {
        params.push(filters.status);
        where += ` AND status = $${params.length}`;
      }
      if (filters?.vehicleType) {
        params.push(filters.vehicleType);
        where += ` AND vehicle_type = $${params.length}`;
      }
      if (filters?.search) {
        params.push(`%${filters.search.toLowerCase()}%`);
        const idx = params.length;
        where += ` AND (LOWER(vehicle_number) LIKE $${idx} OR LOWER(registration_number) LIKE $${idx} OR LOWER(COALESCE(make,'')) LIKE $${idx} OR LOWER(COALESCE(model,'')) LIKE $${idx})`;
      }
      const cntRow = await this.pg.queryOne<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM vehicles ${where}`, params);
      const totalCountPG = Number(cntRow?.cnt || 0);
      const listRes = await this.pg.query<Vehicle>(
        `SELECT *,
           TO_CHAR(purchase_date, 'YYYY-MM-DD') AS purchase_date,
           TO_CHAR(insurance_expiry, 'YYYY-MM-DD') AS insurance_expiry,
           TO_CHAR(fitness_expiry, 'YYYY-MM-DD') AS fitness_expiry,
           TO_CHAR(permit_expiry, 'YYYY-MM-DD') AS permit_expiry,
           TO_CHAR(puc_expiry, 'YYYY-MM-DD') AS puc_expiry,
           TO_CHAR(last_service_date, 'YYYY-MM-DD') AS last_service_date,
           TO_CHAR(next_service_due, 'YYYY-MM-DD') AS next_service_due
         FROM vehicles ${where} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );
      const hydratedPG = await this.pgHydrateVehicleRows(schoolId, listRes.rows);
      return { data: hydratedPG, total: totalCountPG };
    }

    let list: Vehicle[] = [];
    let totalCount = 0;

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        let q = getSupabaseClient()!
          .from('vehicles')
          .select('*', { count: 'exact' })
          .eq('school_id', schoolId)
          .is('deleted_at', null);

        if (filters?.locationId) q = q.eq('location_id', filters.locationId);
        if (filters?.status) q = q.eq('status', filters.status);
        if (filters?.vehicleType) q = q.eq('vehicle_type', filters.vehicleType);
        if (filters?.search) {
          q = q.or(`vehicle_number.ilike.%${filters.search}%,registration_number.ilike.%${filters.search}%,make.ilike.%${filters.search}%,model.ilike.%${filters.search}%`);
        }

        q = q.order('created_at', { ascending: false }).range(offset, offset + limit - 1);
        const { data, error, count } = await q;
        if (!error && data) {
          list = data as Vehicle[];
          totalCount = count || data.length;
        }
      } catch (err) {
        console.warn('[TransportRepository.findVehicles] Supabase fallback:', err);
      }
    }

    if (list.length === 0 && (!isSupabaseDatabaseActive() || !getSupabaseClient())) {
      const all = this.mem.findAll('vehicles', (v: Vehicle) => {
        if (v.school_id !== schoolId || v.deleted_at) return false;
        if (filters?.locationId && v.location_id !== filters.locationId) return false;
        if (filters?.status && v.status !== filters.status) return false;
        if (filters?.vehicleType && v.vehicle_type !== filters.vehicleType) return false;
        if (filters?.search) {
          const s = filters.search.toLowerCase();
          const match =
            v.vehicle_number.toLowerCase().includes(s) ||
            v.registration_number.toLowerCase().includes(s) ||
            (v.make && v.make.toLowerCase().includes(s)) ||
            (v.model && v.model.toLowerCase().includes(s));
          if (!match) return false;
        }
        return true;
      }) as Vehicle[];

      totalCount = all.length;
      list = all.slice(offset, offset + limit);
    }

    // Hydrate each vehicle
    const hydrated = await Promise.all(list.map((v) => this.hydrateVehicle(schoolId, v)));
    return { data: hydrated, total: totalCount };
  }

  async findVehicleById(schoolId: string, id: string): Promise<Vehicle | null> {
    if (this.pg) {
      const row = await this.pg.queryOne<Vehicle>(
        `SELECT *,
           TO_CHAR(purchase_date, 'YYYY-MM-DD') AS purchase_date,
           TO_CHAR(insurance_expiry, 'YYYY-MM-DD') AS insurance_expiry,
           TO_CHAR(fitness_expiry, 'YYYY-MM-DD') AS fitness_expiry,
           TO_CHAR(permit_expiry, 'YYYY-MM-DD') AS permit_expiry,
           TO_CHAR(puc_expiry, 'YYYY-MM-DD') AS puc_expiry,
           TO_CHAR(last_service_date, 'YYYY-MM-DD') AS last_service_date,
           TO_CHAR(next_service_due, 'YYYY-MM-DD') AS next_service_due
         FROM vehicles WHERE school_id = $1 AND id = $2 AND deleted_at IS NULL LIMIT 1`,
        [schoolId, id]
      );
      if (!row) return null;
      const hydrated = await this.pgHydrateVehicleRows(schoolId, [row]);
      return hydrated[0] || row;
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('vehicles')
          .select('*')
          .eq('school_id', schoolId)
          .eq('id', id)
          .is('deleted_at', null)
          .maybeSingle();
        if (!error && data) return this.hydrateVehicle(schoolId, data as Vehicle);
      } catch (err) {
        console.warn('[TransportRepository.findVehicleById] Supabase fallback:', err);
      }
    }

    const item = this.mem.findById('vehicles', id) as Vehicle | null;
    if (!item || item.school_id !== schoolId || item.deleted_at) return null;
    return this.hydrateVehicle(schoolId, item);
  }

  async checkDuplicateRegistration(schoolId: string, registrationNumber: string, excludeId?: string): Promise<boolean> {
    const reg = registrationNumber.trim().toUpperCase();
    if (this.pg) {
      let sql = 'SELECT id FROM vehicles WHERE school_id = $1 AND UPPER(registration_number) = $2 AND deleted_at IS NULL';
      const params: any[] = [schoolId, reg];
      if (excludeId) {
        params.push(excludeId);
        sql += ' AND id <> $3';
      }
      const res = await this.pg.query<{ id: string }>(sql, params);
      return res.rows.length > 0;
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        let q = getSupabaseClient()!
          .from('vehicles')
          .select('id')
          .eq('school_id', schoolId)
          .ilike('registration_number', reg)
          .is('deleted_at', null);
        if (excludeId) q = q.neq('id', excludeId);
        const { data } = await q;
        if (data && data.length > 0) return true;
      } catch (err) {
        console.warn('[TransportRepository.checkDuplicateRegistration] Supabase error:', err);
      }
    }

    const match = this.mem.findAll('vehicles', (v: Vehicle) => {
      if (v.school_id !== schoolId || v.deleted_at) return false;
      if (excludeId && v.id === excludeId) return false;
      return v.registration_number.trim().toUpperCase() === reg;
    });
    return match.length > 0;
  }

  async createVehicle(data: Omit<Vehicle, 'id' | 'created_at' | 'updated_at'>): Promise<Vehicle> {
    if (this.pg) {
      const inserted = await this.pg.insert<Vehicle>('vehicles', {
        school_id: data.school_id,
        location_id: data.location_id || null,
        vehicle_number: data.vehicle_number,
        registration_number: data.registration_number,
        vehicle_type: data.vehicle_type || 'SCHOOL_BUS',
        make: data.make || null,
        model: data.model || null,
        capacity: data.capacity ?? 40,
        fuel_type: data.fuel_type || null,
        purchase_date: data.purchase_date || null,
        insurance_expiry: data.insurance_expiry || null,
        fitness_expiry: data.fitness_expiry || null,
        permit_expiry: data.permit_expiry || null,
        puc_expiry: data.puc_expiry || null,
        gps_device_id: data.gps_device_id || null,
        status: data.status || 'ACTIVE',
        last_service_date: data.last_service_date || null,
        next_service_due: data.next_service_due || null,
        remarks: data.remarks || null,
        created_by: data.created_by || null,
      });
      return (await this.findVehicleById(data.school_id, inserted.id)) || inserted;
    }

    const record: Vehicle = {
      ...data,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    this.mem.insert('vehicles', record);

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data: dbData, error } = await getSupabaseClient()!
          .from('vehicles')
          .insert(record)
          .select('*')
          .single();
        if (!error && dbData) return this.hydrateVehicle(record.school_id, dbData as Vehicle);
      } catch (err) {
        console.warn('[TransportRepository.createVehicle] Supabase fallback:', err);
      }
    }

    return this.hydrateVehicle(record.school_id, record);
  }

  async updateVehicle(schoolId: string, id: string, updates: Partial<Vehicle>): Promise<Vehicle | null> {
    if (this.pg) {
      const existing = await this.findVehicleById(schoolId, id);
      if (!existing) return null;
      const clean: Record<string, any> = {};
      const allowed = [
        'location_id', 'vehicle_number', 'registration_number', 'vehicle_type',
        'make', 'model', 'capacity', 'fuel_type', 'purchase_date',
        'insurance_expiry', 'fitness_expiry', 'permit_expiry', 'puc_expiry',
        'gps_device_id', 'status', 'last_service_date', 'next_service_due',
        'remarks', 'updated_by', 'deleted_at',
      ] as const;
      for (const k of allowed) {
        if ((updates as any)[k] !== undefined) clean[k] = (updates as any)[k];
      }
      if (Object.keys(clean).length > 0) {
        await this.pg.update('vehicles', id, clean);
      }
      return this.findVehicleById(schoolId, id);
    }

    const cleanedUpdates = {
      ...updates,
      updated_at: new Date().toISOString(),
    };

    this.mem.update('vehicles', id, cleanedUpdates);

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('vehicles')
          .update(cleanedUpdates)
          .eq('school_id', schoolId)
          .eq('id', id)
          .select('*')
          .single();
        if (!error && data) return this.hydrateVehicle(schoolId, data as Vehicle);
      } catch (err) {
        console.warn('[TransportRepository.updateVehicle] Supabase fallback:', err);
      }
    }

    const item = this.mem.findById('vehicles', id) as Vehicle | null;
    return item ? this.hydrateVehicle(schoolId, item) : null;
  }

  private async hydrateVehicle(schoolId: string, v: Vehicle): Promise<Vehicle> {
    // 1. Location
    let location: Location | undefined;
    if (v.location_id) {
      location = (this.mem.findById('locations', v.location_id) as Location) || undefined;
    }

    // 2. Active Driver assignment
    let currentDriverAssignment: VehicleDriverAssignment | undefined;
    let currentDriver: User | undefined;

    const driverAssignments = this.mem.findAll('vehicle_driver_assignments', (a: VehicleDriverAssignment) =>
      a.school_id === schoolId && a.vehicle_id === v.id && a.status === 'ACTIVE' && !a.deleted_at
    ) as VehicleDriverAssignment[];

    if (driverAssignments.length > 0) {
      currentDriverAssignment = driverAssignments[0];
      const driverUser = this.mem.findById('users', currentDriverAssignment.driver_user_id) as User | null;
      if (driverUser) currentDriver = driverUser;
    }

    // 3. Assigned Route
    let currentRoute: TransportRoute | undefined;
    const routes = this.mem.findAll('transport_routes', (r: TransportRoute) =>
      r.school_id === schoolId && r.assigned_vehicle_id === v.id && r.status === 'ACTIVE' && !r.deleted_at
    ) as TransportRoute[];
    if (routes.length > 0) currentRoute = routes[0];

    // 4. Assigned student count
    const studentAssignments = this.mem.findAll('student_transport_assignments', (a: StudentTransportAssignment) => {
      const matchVehicle = a.vehicle_id === v.id || Boolean(currentRoute && a.route_id === currentRoute.id);
      return a.school_id === schoolId && matchVehicle && a.status === 'ACTIVE' && !a.deleted_at;
    });
    const assignedCount = studentAssignments.length;
    const capacity = v.capacity || 0;
    const availableSeats = Math.max(0, capacity - assignedCount);
    const utilizationPct = capacity > 0 ? Math.round((assignedCount / capacity) * 100) : 0;
    const maintenanceStatus = this.computeMaintenanceStatus(v.next_service_due);

    return {
      ...v,
      location,
      current_driver: currentDriver,
      current_driver_assignment: currentDriverAssignment,
      current_route: currentRoute,
      assigned_student_count: assignedCount,
      available_seats: availableSeats,
      utilization_percentage: utilizationPct,
      maintenance_status: maintenanceStatus,
    };
  }

  // ======================================================================
  // 2. Driver / Staff Integration
  // ======================================================================

  async assignDriverToVehicle(
    schoolId: string,
    vehicleId: string,
    driverUserId: string,
    options?: {
      licenseNumber?: string;
      licenseExpiry?: string;
      startDate?: string;
      createdBy?: string;
    }
  ): Promise<VehicleDriverAssignment> {
    const todayDate = new Date().toISOString().split('T')[0];

    if (this.pg) {
      return this.pg.withTransaction(async (client) => {
        await client.query(
          `UPDATE vehicle_driver_assignments
           SET status = 'INACTIVE', end_date = $3::date, updated_at = NOW()
           WHERE school_id = $1 AND vehicle_id = $2 AND status = 'ACTIVE' AND deleted_at IS NULL`,
          [schoolId, vehicleId, todayDate]
        );
        const ins = await client.query<VehicleDriverAssignment>(
          `INSERT INTO vehicle_driver_assignments (
             school_id, vehicle_id, driver_user_id, license_number, license_expiry,
             start_date, end_date, is_primary, status, created_by
           ) VALUES ($1,$2,$3,$4,$5,$6::date,NULL,TRUE,'ACTIVE',$7)
           RETURNING *`,
          [
            schoolId,
            vehicleId,
            driverUserId,
            options?.licenseNumber || null,
            options?.licenseExpiry || null,
            options?.startDate || todayDate,
            options?.createdBy || null,
          ]
        );
        return ins.rows[0];
      });
    }

    // 1. Deactivate existing active assignments for this vehicle
    const existingActive = this.mem.findAll('vehicle_driver_assignments', (a: VehicleDriverAssignment) =>
      a.school_id === schoolId && a.vehicle_id === vehicleId && a.status === 'ACTIVE'
    ) as VehicleDriverAssignment[];

    const nowIso = new Date().toISOString();

    for (const a of existingActive) {
      this.mem.update('vehicle_driver_assignments', a.id, {
        status: 'INACTIVE',
        end_date: todayDate,
        updated_at: nowIso,
      });
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        await getSupabaseClient()!
          .from('vehicle_driver_assignments')
          .update({ status: 'INACTIVE', end_date: todayDate, updated_at: nowIso })
          .eq('school_id', schoolId)
          .eq('vehicle_id', vehicleId)
          .eq('status', 'ACTIVE');
      } catch (err) {
        console.warn('[TransportRepository.assignDriverToVehicle] Error in deactivating:', err);
      }
    }

    // 2. Insert new assignment
    const newRecord: VehicleDriverAssignment = {
      id: crypto.randomUUID(),
      school_id: schoolId,
      vehicle_id: vehicleId,
      driver_user_id: driverUserId,
      license_number: options?.licenseNumber || null,
      license_expiry: options?.licenseExpiry || null,
      start_date: options?.startDate || todayDate,
      end_date: null,
      is_primary: true,
      status: 'ACTIVE',
      created_by: options?.createdBy || null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    this.mem.insert('vehicle_driver_assignments', newRecord);

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('vehicle_driver_assignments')
          .insert(newRecord)
          .select('*')
          .single();
        if (!error && data) return data as VehicleDriverAssignment;
      } catch (err) {
        console.warn('[TransportRepository.assignDriverToVehicle] Supabase fallback:', err);
      }
    }

    return newRecord;
  }

  async findDriverAssignments(schoolId: string, vehicleId?: string): Promise<VehicleDriverAssignment[]> {
    if (this.pg) {
      let sql = `SELECT vda.*,
           TO_CHAR(vda.license_expiry, 'YYYY-MM-DD') AS license_expiry,
           TO_CHAR(vda.start_date, 'YYYY-MM-DD') AS start_date,
           TO_CHAR(vda.end_date, 'YYYY-MM-DD') AS end_date,
           (to_jsonb(u) - 'password_hash') AS driver,
           to_jsonb(v) AS vehicle
         FROM vehicle_driver_assignments vda
         LEFT JOIN users u ON u.id = vda.driver_user_id
         LEFT JOIN vehicles v ON v.id = vda.vehicle_id
         WHERE vda.school_id = $1 AND vda.deleted_at IS NULL`;
      const params: any[] = [schoolId];
      if (vehicleId) {
        params.push(vehicleId);
        sql += ` AND vda.vehicle_id = $2`;
      }
      sql += ` ORDER BY vda.created_at DESC`;
      const res = await this.pg.query<VehicleDriverAssignment>(sql, params);
      return res.rows;
    }

    let list: VehicleDriverAssignment[] = [];
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        let q = getSupabaseClient()!
          .from('vehicle_driver_assignments')
          .select('*')
          .eq('school_id', schoolId)
          .is('deleted_at', null);
        if (vehicleId) q = q.eq('vehicle_id', vehicleId);
        q = q.order('created_at', { ascending: false });
        const { data, error } = await q;
        if (!error && data) list = data as VehicleDriverAssignment[];
      } catch (err) {
        console.warn('[TransportRepository.findDriverAssignments] Supabase error:', err);
      }
    }

    if (list.length === 0) {
      list = this.mem.findAll('vehicle_driver_assignments', (a: VehicleDriverAssignment) => {
        if (a.school_id !== schoolId || a.deleted_at) return false;
        if (vehicleId && a.vehicle_id !== vehicleId) return false;
        return true;
      }) as VehicleDriverAssignment[];
    }

    // Hydrate driver user details
    return list.map((a) => ({
      ...a,
      driver: (this.mem.findById('users', a.driver_user_id) as User) || undefined,
      vehicle: (this.mem.findById('vehicles', a.vehicle_id) as Vehicle) || undefined,
    }));
  }

  // ----------------------------------------------------------------------
  // Driver Profiles & Eligibility
  // ----------------------------------------------------------------------
  async findEligibleDrivers(schoolId: string): Promise<Array<User & { driver_profile?: TransportDriverProfile }>> {
    if (this.pg) {
      const res = await this.pg.query<User & { driver_profile: TransportDriverProfile }>(
        `SELECT (to_jsonb(u) - 'password_hash') AS user_obj,
           (to_jsonb(tdp) || jsonb_build_object('license_expiry', TO_CHAR(tdp.license_expiry, 'YYYY-MM-DD'))) AS driver_profile
         FROM transport_driver_profiles tdp
         JOIN users u ON u.id = tdp.user_id
         WHERE tdp.school_id = $1
           AND tdp.driver_eligible = TRUE
           AND tdp.status = 'ACTIVE'
           AND tdp.deleted_at IS NULL
           AND u.status = 'ACTIVE'
           AND u.deleted_at IS NULL
         ORDER BY u.first_name ASC, u.last_name ASC`,
        [schoolId]
      );
      return res.rows.map((r: any) => ({
        ...r.user_obj,
        driver_profile: r.driver_profile,
      }));
    }

    let profiles: TransportDriverProfile[] = [];

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('transport_driver_profiles')
          .select('*')
          .eq('school_id', schoolId)
          .eq('driver_eligible', true)
          .eq('status', 'ACTIVE')
          .is('deleted_at', null);
        if (!error && data) {
          profiles = data as TransportDriverProfile[];
          for (const p of profiles) {
            if (!this.mem.findById('transport_driver_profiles', p.id)) {
              this.mem.insert('transport_driver_profiles', p);
            }
          }
        }
      } catch (err) {
        console.warn('[TransportRepository.findEligibleDrivers] Supabase error:', err);
      }
    }

    if (profiles.length === 0) {
      profiles = this.mem.findAll('transport_driver_profiles', (p: TransportDriverProfile) => {
        return p.school_id === schoolId && p.driver_eligible && p.status === 'ACTIVE' && !p.deleted_at;
      }) as TransportDriverProfile[];
    }

    // Hydrate matching users
    const eligibleUsers: Array<User & { driver_profile?: TransportDriverProfile }> = [];
    for (const p of profiles) {
      let user = this.mem.findById('users', p.user_id) as User | null;
      if (!user && isSupabaseDatabaseActive() && getSupabaseClient()) {
        try {
          const { data } = await getSupabaseClient()!.from('users').select('*').eq('id', p.user_id).single();
          if (data) {
            user = data as User;
            this.mem.insert('users', user);
          }
        } catch {}
      }

      if (user && user.status === 'ACTIVE' && !user.deleted_at) {
        eligibleUsers.push({
          ...user,
          driver_profile: p,
        });
      }
    }

    return eligibleUsers;
  }

  async upsertDriverProfile(
    schoolId: string,
    input: Partial<TransportDriverProfile> & { user_id: string }
  ): Promise<TransportDriverProfile> {
    if (this.pg) {
      const contactPhone = input.contact_phone || (input as any).contact_number || null;
      const remarks = input.remarks || (input as any).notes || null;
      const row = await this.pg.queryOne<TransportDriverProfile>(
        `INSERT INTO transport_driver_profiles (
           school_id, user_id, driver_eligible, license_number, license_type,
           license_expiry, contact_phone, status, remarks
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (school_id, user_id) DO UPDATE SET
           driver_eligible = EXCLUDED.driver_eligible,
           license_number = COALESCE(EXCLUDED.license_number, transport_driver_profiles.license_number),
           license_type = COALESCE(EXCLUDED.license_type, transport_driver_profiles.license_type),
           license_expiry = COALESCE(EXCLUDED.license_expiry, transport_driver_profiles.license_expiry),
           contact_phone = COALESCE(EXCLUDED.contact_phone, transport_driver_profiles.contact_phone),
           status = EXCLUDED.status,
           remarks = COALESCE(EXCLUDED.remarks, transport_driver_profiles.remarks),
           deleted_at = NULL,
           updated_at = NOW()
         RETURNING *, TO_CHAR(license_expiry, 'YYYY-MM-DD') AS license_expiry`,
        [
          schoolId,
          input.user_id,
          input.driver_eligible ?? true,
          input.license_number || null,
          input.license_type || 'COMMERCIAL_HEAVY',
          input.license_expiry || null,
          contactPhone,
          input.status || 'ACTIVE',
          remarks,
        ]
      );
      return row!;
    }

    const existing = this.mem.findAll('transport_driver_profiles', (p: TransportDriverProfile) =>
      p.school_id === schoolId && p.user_id === input.user_id
    ) as TransportDriverProfile[];

    const nowIso = new Date().toISOString();
    let saved: TransportDriverProfile;

    if (existing.length > 0) {
      saved = this.mem.update('transport_driver_profiles', existing[0].id, {
        ...input,
        driver_eligible: input.driver_eligible ?? true,
        status: input.status || 'ACTIVE',
        updated_at: nowIso,
      }) as TransportDriverProfile;
    } else {
      saved = this.mem.insert('transport_driver_profiles', {
        id: crypto.randomUUID(),
        school_id: schoolId,
        user_id: input.user_id,
        driver_eligible: input.driver_eligible ?? true,
        license_number: input.license_number || null,
        license_type: input.license_type || 'COMMERCIAL_HEAVY',
        license_expiry: input.license_expiry || null,
        contact_phone: input.contact_phone || null,
        status: input.status || 'ACTIVE',
        remarks: input.remarks || null,
        created_at: nowIso,
        updated_at: nowIso,
      }) as TransportDriverProfile;
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        await getSupabaseClient()!
          .from('transport_driver_profiles')
          .upsert(saved, { onConflict: 'school_id, user_id' });
      } catch (err) {
        console.warn('[TransportRepository.upsertDriverProfile] Supabase error:', err);
      }
    }

    return saved;
  }

  // ======================================================================
  // 3. Transport Routes Master
  // ======================================================================

  async findRoutes(
    schoolId: string,
    filters?: RouteFilters,
    limit: number = 50,
    offset: number = 0
  ): Promise<{ data: TransportRoute[]; total: number }> {
    if (this.pg) {
      let where = 'WHERE school_id = $1 AND deleted_at IS NULL';
      const params: any[] = [schoolId];
      if (filters?.locationId) {
        params.push(filters.locationId);
        where += ` AND location_id = $${params.length}`;
      }
      if (filters?.status) {
        params.push(filters.status);
        where += ` AND status = $${params.length}`;
      }
      if (filters?.search) {
        params.push(`%${filters.search.toLowerCase()}%`);
        const idx = params.length;
        where += ` AND (LOWER(route_name) LIKE $${idx} OR LOWER(route_code) LIKE $${idx} OR LOWER(start_point) LIKE $${idx} OR LOWER(end_point) LIKE $${idx})`;
      }
      const cntRow = await this.pg.queryOne<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM transport_routes ${where}`, params);
      const totalPG = Number(cntRow?.cnt || 0);
      const res = await this.pg.query<TransportRoute>(
        `SELECT * FROM transport_routes ${where} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );
      const hydratedPG = await this.pgHydrateRouteRows(schoolId, res.rows);
      return { data: hydratedPG, total: totalPG };
    }

    let list: TransportRoute[] = [];
    let totalCount = 0;

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        let q = getSupabaseClient()!
          .from('transport_routes')
          .select('*', { count: 'exact' })
          .eq('school_id', schoolId)
          .is('deleted_at', null);

        if (filters?.locationId) q = q.eq('location_id', filters.locationId);
        if (filters?.status) q = q.eq('status', filters.status);
        if (filters?.search) {
          q = q.or(`route_name.ilike.%${filters.search}%,route_code.ilike.%${filters.search}%,start_point.ilike.%${filters.search}%,end_point.ilike.%${filters.search}%`);
        }

        q = q.order('created_at', { ascending: false }).range(offset, offset + limit - 1);
        const { data, error, count } = await q;
        if (!error && data) {
          list = data as TransportRoute[];
          totalCount = count || data.length;
        }
      } catch (err) {
        console.warn('[TransportRepository.findRoutes] Supabase fallback:', err);
      }
    }

    if (list.length === 0 && (!isSupabaseDatabaseActive() || !getSupabaseClient())) {
      const all = this.mem.findAll('transport_routes', (r: TransportRoute) => {
        if (r.school_id !== schoolId || r.deleted_at) return false;
        if (filters?.locationId && r.location_id !== filters.locationId) return false;
        if (filters?.status && r.status !== filters.status) return false;
        if (filters?.search) {
          const s = filters.search.toLowerCase();
          const match =
            r.route_name.toLowerCase().includes(s) ||
            r.route_code.toLowerCase().includes(s) ||
            r.start_point.toLowerCase().includes(s) ||
            r.end_point.toLowerCase().includes(s);
          if (!match) return false;
        }
        return true;
      }) as TransportRoute[];

      totalCount = all.length;
      list = all.slice(offset, offset + limit);
    }

    const hydrated = await Promise.all(list.map((r) => this.hydrateRoute(schoolId, r)));
    return { data: hydrated, total: totalCount };
  }

  async findRouteById(schoolId: string, id: string): Promise<TransportRoute | null> {
    if (this.pg) {
      const row = await this.pg.queryOne<TransportRoute>(
        'SELECT * FROM transport_routes WHERE school_id = $1 AND id = $2 AND deleted_at IS NULL LIMIT 1',
        [schoolId, id]
      );
      if (!row) return null;
      const hydrated = await this.pgHydrateRouteRows(schoolId, [row]);
      return hydrated[0] || row;
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('transport_routes')
          .select('*')
          .eq('school_id', schoolId)
          .eq('id', id)
          .is('deleted_at', null)
          .maybeSingle();
        if (!error && data) return this.hydrateRoute(schoolId, data as TransportRoute);
      } catch (err) {
        console.warn('[TransportRepository.findRouteById] Supabase fallback:', err);
      }
    }

    const item = this.mem.findById('transport_routes', id) as TransportRoute | null;
    if (!item || item.school_id !== schoolId || item.deleted_at) return null;
    return this.hydrateRoute(schoolId, item);
  }

  async checkDuplicateRouteCode(schoolId: string, routeCode: string, excludeId?: string): Promise<boolean> {
    const code = routeCode.trim().toUpperCase();
    if (this.pg) {
      let sql = 'SELECT id FROM transport_routes WHERE school_id = $1 AND UPPER(route_code) = $2 AND deleted_at IS NULL';
      const params: any[] = [schoolId, code];
      if (excludeId) {
        params.push(excludeId);
        sql += ' AND id <> $3';
      }
      const res = await this.pg.query<{ id: string }>(sql, params);
      return res.rows.length > 0;
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        let q = getSupabaseClient()!
          .from('transport_routes')
          .select('id')
          .eq('school_id', schoolId)
          .ilike('route_code', code)
          .is('deleted_at', null);
        if (excludeId) q = q.neq('id', excludeId);
        const { data } = await q;
        if (data && data.length > 0) return true;
      } catch (err) {
        console.warn('[TransportRepository.checkDuplicateRouteCode] Supabase error:', err);
      }
    }

    const match = this.mem.findAll('transport_routes', (r: TransportRoute) => {
      if (r.school_id !== schoolId || r.deleted_at) return false;
      if (excludeId && r.id === excludeId) return false;
      return r.route_code.trim().toUpperCase() === code;
    });
    return match.length > 0;
  }

  async createRoute(data: Omit<TransportRoute, 'id' | 'created_at' | 'updated_at'>): Promise<TransportRoute> {
    if (this.pg) {
      const inserted = await this.pg.insert<TransportRoute>('transport_routes', {
        school_id: data.school_id,
        location_id: data.location_id || null,
        route_name: data.route_name,
        route_code: data.route_code,
        route_type: data.route_type || 'BOTH',
        start_point: data.start_point,
        end_point: data.end_point,
        estimated_duration_mins: data.estimated_duration_mins || null,
        distance_km: data.distance_km || null,
        assigned_vehicle_id: data.assigned_vehicle_id || null,
        primary_driver_user_id: data.primary_driver_user_id || null,
        status: data.status || 'ACTIVE',
        notes: data.notes || null,
        created_by: data.created_by || null,
      });
      return (await this.findRouteById(data.school_id, inserted.id)) || inserted;
    }

    const record: TransportRoute = {
      ...data,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    this.mem.insert('transport_routes', record);

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data: dbData, error } = await getSupabaseClient()!
          .from('transport_routes')
          .insert(record)
          .select('*')
          .single();
        if (!error && dbData) return this.hydrateRoute(record.school_id, dbData as TransportRoute);
      } catch (err) {
        console.warn('[TransportRepository.createRoute] Supabase fallback:', err);
      }
    }

    return this.hydrateRoute(record.school_id, record);
  }

  async updateRoute(schoolId: string, id: string, updates: Partial<TransportRoute>): Promise<TransportRoute | null> {
    if (this.pg) {
      const existing = await this.findRouteById(schoolId, id);
      if (!existing) return null;
      const clean: Record<string, any> = {};
      const allowed = [
        'location_id', 'route_name', 'route_code', 'route_type', 'start_point', 'end_point',
        'estimated_duration_mins', 'distance_km', 'assigned_vehicle_id', 'primary_driver_user_id',
        'status', 'notes', 'updated_by', 'deleted_at',
      ] as const;
      for (const k of allowed) {
        if ((updates as any)[k] !== undefined) clean[k] = (updates as any)[k];
      }
      if (Object.keys(clean).length > 0) {
        await this.pg.update('transport_routes', id, clean);
      }
      return this.findRouteById(schoolId, id);
    }

    const cleanedUpdates = {
      ...updates,
      updated_at: new Date().toISOString(),
    };

    this.mem.update('transport_routes', id, cleanedUpdates);

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('transport_routes')
          .update(cleanedUpdates)
          .eq('school_id', schoolId)
          .eq('id', id)
          .select('*')
          .single();
        if (!error && data) return this.hydrateRoute(schoolId, data as TransportRoute);
      } catch (err) {
        console.warn('[TransportRepository.updateRoute] Supabase fallback:', err);
      }
    }

    const item = this.mem.findById('transport_routes', id) as TransportRoute | null;
    return item ? this.hydrateRoute(schoolId, item) : null;
  }

  private async hydrateRoute(schoolId: string, r: TransportRoute): Promise<TransportRoute> {
    // 1. Location
    const location = r.location_id ? (this.mem.findById('locations', r.location_id) as Location) || undefined : undefined;

    // 2. Assigned Vehicle
    let assignedVehicle: Vehicle | undefined;
    if (r.assigned_vehicle_id) {
      assignedVehicle = (this.mem.findById('vehicles', r.assigned_vehicle_id) as Vehicle) || undefined;
      if (!assignedVehicle && isSupabaseDatabaseActive() && getSupabaseClient()) {
        try {
          const { data: dbV } = await getSupabaseClient()!
            .from('vehicles')
            .select('*')
            .eq('school_id', schoolId)
            .eq('id', r.assigned_vehicle_id)
            .is('deleted_at', null)
            .maybeSingle();
          if (dbV) {
            assignedVehicle = dbV as Vehicle;
            if (!this.mem.findById('vehicles', dbV.id)) {
              this.mem.insert('vehicles', dbV);
            }
          }
        } catch (err) {
          console.warn('[TransportRepository.hydrateRoute] Error fetching vehicle:', err);
        }
      }
    }

    // 3. Primary Driver
    let primaryDriver: User | undefined;
    if (r.primary_driver_user_id) {
      primaryDriver = (this.mem.findById('users', r.primary_driver_user_id) as User) || undefined;
    }

    // 4. Stops
    const stops = await this.findStopsByRoute(schoolId, r.id);

    // 5. Assigned students count
    let assignedCount = 0;
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { count, error } = await getSupabaseClient()!
          .from('student_transport_assignments')
          .select('*', { count: 'exact', head: true })
          .eq('school_id', schoolId)
          .eq('route_id', r.id)
          .eq('status', 'ACTIVE')
          .is('deleted_at', null);
        if (!error && count !== null) {
          assignedCount = count;
        } else {
          const assignments = this.mem.findAll('student_transport_assignments', (a: StudentTransportAssignment) =>
            a.school_id === schoolId && a.route_id === r.id && a.status === 'ACTIVE' && !a.deleted_at
          );
          assignedCount = assignments.length;
        }
      } catch {
        const assignments = this.mem.findAll('student_transport_assignments', (a: StudentTransportAssignment) =>
          a.school_id === schoolId && a.route_id === r.id && a.status === 'ACTIVE' && !a.deleted_at
        );
        assignedCount = assignments.length;
      }
    } else {
      const assignments = this.mem.findAll('student_transport_assignments', (a: StudentTransportAssignment) =>
        a.school_id === schoolId && a.route_id === r.id && a.status === 'ACTIVE' && !a.deleted_at
      );
      assignedCount = assignments.length;
    }

    const capacity = assignedVehicle?.capacity || 0;
    const availableSeats = Math.max(0, capacity - assignedCount);
    const utilizationPct = capacity > 0 ? Math.round((assignedCount / capacity) * 100) : 0;

    if (assignedVehicle) {
      assignedVehicle = {
        ...assignedVehicle,
        assigned_student_count: assignedCount,
        available_seats: availableSeats,
      };
    }

    return {
      ...r,
      location,
      assigned_vehicle: assignedVehicle,
      primary_driver: primaryDriver,
      stops,
      stops_count: stops.length,
      assigned_student_count: assignedCount,
      capacity,
      available_seats: availableSeats,
      utilization_percentage: utilizationPct,
    };
  }

  // ======================================================================
  // 4. Route Stops
  // ======================================================================

  async findStopsByRoute(schoolId: string, routeId: string): Promise<TransportRouteStop[]> {
    if (this.pg) {
      return this.pg.findAll<TransportRouteStop>(
        'transport_route_stops',
        'school_id = $1 AND route_id = $2 AND deleted_at IS NULL ORDER BY sequence_number ASC',
        [schoolId, routeId]
      );
    }

    let list: TransportRouteStop[] = [];

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('transport_route_stops')
          .select('*')
          .eq('school_id', schoolId)
          .eq('route_id', routeId)
          .is('deleted_at', null)
          .order('sequence_number', { ascending: true });
        if (!error && data) list = data as TransportRouteStop[];
      } catch (err) {
        console.warn('[TransportRepository.findStopsByRoute] Supabase fallback:', err);
      }
    }

    if (list.length === 0) {
      list = this.mem.findAll('transport_route_stops', (s: TransportRouteStop) =>
        s.school_id === schoolId && s.route_id === routeId && !s.deleted_at
      ) as TransportRouteStop[];
      list.sort((a, b) => a.sequence_number - b.sequence_number);
    }

    return list;
  }

  async createStop(data: Omit<TransportRouteStop, 'id' | 'created_at' | 'updated_at'>): Promise<TransportRouteStop> {
    if (this.pg) {
      return this.pg.withTransaction(async (client) => {
        await client.query('SELECT id FROM transport_routes WHERE school_id=$1 AND id=$2 FOR UPDATE', [data.school_id, data.route_id]);
        await this.moveArchivedStopSequences(client, data.school_id, data.route_id);
        const inserted = await client.query<TransportRouteStop>(
          `INSERT INTO transport_route_stops (school_id,route_id,stop_name,stop_code,address_landmark,sequence_number,
            pickup_time,drop_time,latitude,longitude,status,notes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
          [data.school_id, data.route_id, data.stop_name, data.stop_code || null,
            data.address_landmark || (data as any).landmark || null, data.sequence_number,
            data.pickup_time || null, data.drop_time || null, data.latitude ?? null,
            data.longitude ?? null, data.status || 'ACTIVE', data.notes || null]
        );
        return inserted.rows[0];
      });
    }

    const record: TransportRouteStop = {
      ...data,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    this.mem.insert('transport_route_stops', record);

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data: dbData, error } = await getSupabaseClient()!
          .from('transport_route_stops')
          .insert(record)
          .select('*')
          .single();
        if (!error && dbData) return dbData as TransportRouteStop;
      } catch (err) {
        console.warn('[TransportRepository.createStop] Supabase fallback:', err);
      }
    }

    return record;
  }

  async updateStop(schoolId: string, stopId: string, updates: Partial<TransportRouteStop>): Promise<TransportRouteStop | null> {
    if (this.pg) {
      const clean: Record<string, any> = {};
      for (const k of ['stop_name', 'sequence_number', 'pickup_time', 'drop_time', 'landmark', 'latitude', 'longitude', 'monthly_fee_hint'] as const) {
        if ((updates as any)[k] !== undefined) clean[k] = (updates as any)[k];
      }
      if (Object.keys(clean).length === 0) {
        return this.pg.queryOne<TransportRouteStop>('SELECT * FROM transport_route_stops WHERE school_id = $1 AND id = $2 AND deleted_at IS NULL', [schoolId, stopId]);
      }
      return this.pg.update<TransportRouteStop>('transport_route_stops', stopId, clean);
    }

    const cleanedUpdates = {
      ...updates,
      updated_at: new Date().toISOString(),
    };

    this.mem.update('transport_route_stops', stopId, cleanedUpdates);

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('transport_route_stops')
          .update(cleanedUpdates)
          .eq('school_id', schoolId)
          .eq('id', stopId)
          .select('*')
          .single();
        if (!error && data) return data as TransportRouteStop;
      } catch (err) {
        console.warn('[TransportRepository.updateStop] Supabase fallback:', err);
      }
    }

    return this.mem.findById('transport_route_stops', stopId) as TransportRouteStop | null;
  }

  async deleteStop(schoolId: string, stopId: string): Promise<boolean> {
    if (this.pg) {
      return this.pg.withTransaction(async (client) => {
        const found = await client.query<{ route_id: string }>(
          'SELECT route_id FROM transport_route_stops WHERE school_id=$1 AND id=$2 AND deleted_at IS NULL', [schoolId, stopId]);
        if (!found.rows[0]) return false;
        const routeId = found.rows[0].route_id;
        await client.query('SELECT id FROM transport_routes WHERE school_id=$1 AND id=$2 FOR UPDATE', [schoolId, routeId]);
        const result = await client.query(
          `UPDATE transport_route_stops SET deleted_at=NOW(), updated_at=NOW(),
             sequence_number=(SELECT LEAST(0,MIN(sequence_number))-1 FROM transport_route_stops WHERE route_id=$3)
           WHERE school_id=$1 AND id=$2 AND route_id=$3 AND deleted_at IS NULL`,
          [schoolId, stopId, routeId]);
        if ((result.rowCount ?? 0) > 0) {
          const remaining = await client.query<{ id: string }>(
            'SELECT id FROM transport_route_stops WHERE school_id=$1 AND route_id=$2 AND deleted_at IS NULL ORDER BY sequence_number',
            [schoolId, routeId]);
          const floor = await client.query<{ minimum: number }>(
            'SELECT LEAST(0,MIN(sequence_number)) AS minimum FROM transport_route_stops WHERE route_id=$1', [routeId]);
          const minimum = Number(floor.rows[0]?.minimum || 0);
          for (let i = 0; i < remaining.rows.length; i++) {
            await client.query('UPDATE transport_route_stops SET sequence_number=$1 WHERE id=$2',
              [minimum - i - 1, remaining.rows[i].id]);
          }
          for (let i = 0; i < remaining.rows.length; i++) {
            await client.query('UPDATE transport_route_stops SET sequence_number=$1, updated_at=NOW() WHERE id=$2',
              [i + 1, remaining.rows[i].id]);
          }
        }
        return (result.rowCount ?? 0) > 0;
      });
    }

    this.mem.update('transport_route_stops', stopId, { deleted_at: new Date().toISOString() });
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        await getSupabaseClient()!
          .from('transport_route_stops')
          .update({ deleted_at: new Date().toISOString() })
          .eq('school_id', schoolId)
          .eq('id', stopId);
      } catch (err) {
        console.warn('[TransportRepository.deleteStop] Supabase error:', err);
      }
    }
    return true;
  }

  async reorderStops(schoolId: string, routeId: string, stopIdsInOrder: string[]): Promise<TransportRouteStop[]> {
    if (this.pg) {
      await this.pg.withTransaction(async (client) => {
        await client.query('SELECT id FROM transport_routes WHERE school_id=$1 AND id=$2 FOR UPDATE', [schoolId, routeId]);
        await this.moveArchivedStopSequences(client, schoolId, routeId);
        const active = await client.query<{ id: string }>(
          'SELECT id FROM transport_route_stops WHERE school_id=$1 AND route_id=$2 AND deleted_at IS NULL', [schoolId, routeId]);
        if (active.rows.length !== stopIdsInOrder.length || new Set(stopIdsInOrder).size !== stopIdsInOrder.length ||
          stopIdsInOrder.some(id => !active.rows.some(row => row.id === id))) {
          throw new Error('Stop order must contain every active stop in this route exactly once');
        }
        const floor = await client.query<{ minimum: number }>(
          'SELECT LEAST(0,MIN(sequence_number)) AS minimum FROM transport_route_stops WHERE route_id=$1', [routeId]);
        const minimum = Number(floor.rows[0]?.minimum || 0);
        for (let i = 0; i < stopIdsInOrder.length; i++) {
          await client.query(
            'UPDATE transport_route_stops SET sequence_number = $1 WHERE school_id = $2 AND route_id = $3 AND id = $4 AND deleted_at IS NULL',
            [minimum - i - 1, schoolId, routeId, stopIdsInOrder[i]]
          );
        }
        for (let i = 0; i < stopIdsInOrder.length; i++) {
          await client.query(
            'UPDATE transport_route_stops SET sequence_number = $1, updated_at = NOW() WHERE school_id = $2 AND route_id = $3 AND id = $4 AND deleted_at IS NULL',
            [i + 1, schoolId, routeId, stopIdsInOrder[i]]
          );
        }
      });
      return this.findStopsByRoute(schoolId, routeId);
    }

    const updatedStops: TransportRouteStop[] = [];

    for (let index = 0; index < stopIdsInOrder.length; index++) {
      const stopId = stopIdsInOrder[index];
      const seq = index + 1;
      this.mem.update('transport_route_stops', stopId, {
        sequence_number: seq,
        updated_at: new Date().toISOString(),
      });

      if (isSupabaseDatabaseActive() && getSupabaseClient()) {
        try {
          await getSupabaseClient()!
            .from('transport_route_stops')
            .update({ sequence_number: seq, updated_at: new Date().toISOString() })
            .eq('school_id', schoolId)
            .eq('id', stopId);
        } catch (err) {
          console.warn('[TransportRepository.reorderStops] Supabase error:', err);
        }
      }
    }

    return this.findStopsByRoute(schoolId, routeId);
  }

  /** Preserve archived stops while freeing their positive sequence numbers under the existing unique constraint. */
  private async moveArchivedStopSequences(client: { query: (sql: string, values?: any[]) => Promise<any> }, schoolId: string, routeId: string): Promise<void> {
    const archived = await client.query(
      'SELECT id FROM transport_route_stops WHERE school_id=$1 AND route_id=$2 AND deleted_at IS NOT NULL ORDER BY id',
      [schoolId, routeId]);
    const floor = await client.query(
      'SELECT LEAST(0,MIN(sequence_number)) AS minimum FROM transport_route_stops WHERE route_id=$1', [routeId]);
    const minimum = Number(floor.rows[0]?.minimum || 0);
    for (let i = 0; i < archived.rows.length; i++) {
      await client.query('UPDATE transport_route_stops SET sequence_number=$1 WHERE id=$2',
        [minimum - i - 1, archived.rows[i].id]);
    }
  }

  // ======================================================================
  // 5. Student Transport Assignment
  // ======================================================================

  async findStudentActiveAssignment(schoolId: string, studentUserId: string, academicSessionId?: string): Promise<StudentTransportAssignment | null> {
    if (this.pg) {
      let sql = `SELECT sta.*,
           TO_CHAR(sta.start_date, 'YYYY-MM-DD') AS start_date,
           TO_CHAR(sta.end_date, 'YYYY-MM-DD') AS end_date,
           (to_jsonb(u) - 'password_hash') AS student,
           to_jsonb(sess) AS session,
           to_jsonb(loc) AS location,
           to_jsonb(tr) AS route,
           to_jsonb(ps) AS pickup_stop,
           to_jsonb(ds) AS drop_stop,
           to_jsonb(v) AS vehicle,
           COALESCE(cls.display_name, cls.name) AS class_name,
           sec.name AS section_name,
           COALESCE(sae.admission_number, sp.admission_number, u.username) AS admission_number,
           sae.roll_number AS roll_number
         FROM student_transport_assignments sta
         LEFT JOIN users u ON u.id = sta.student_user_id
         LEFT JOIN student_profiles sp ON sp.user_id = sta.student_user_id AND sp.school_id = sta.school_id
         LEFT JOIN academic_sessions sess ON sess.id = sta.academic_session_id
         LEFT JOIN locations loc ON loc.id = sta.location_id
         LEFT JOIN transport_routes tr ON tr.id = sta.route_id
         LEFT JOIN transport_route_stops ps ON ps.id = sta.pickup_stop_id
         LEFT JOIN transport_route_stops ds ON ds.id = sta.drop_stop_id
         LEFT JOIN vehicles v ON v.id = sta.vehicle_id
         LEFT JOIN LATERAL (
           SELECT e.class_id, e.section_id, e.admission_number, e.roll_number
           FROM student_academic_enrollments e
           WHERE e.school_id = sta.school_id AND e.student_user_id = sta.student_user_id AND e.academic_session_id = sta.academic_session_id AND e.deleted_at IS NULL
           ORDER BY (e.enrollment_status IN ('ENROLLED', 'ACTIVE')) DESC, e.created_at DESC
           LIMIT 1
         ) sae ON TRUE
         LEFT JOIN classes cls ON cls.id = sae.class_id
         LEFT JOIN sections sec ON sec.id = sae.section_id
         WHERE sta.school_id = $1 AND sta.student_user_id = $2 AND sta.status = 'ACTIVE' AND sta.deleted_at IS NULL`;
      const params: any[] = [schoolId, studentUserId];
      if (academicSessionId) {
        params.push(academicSessionId);
        sql += ` AND sta.academic_session_id = $3`;
      }
      sql += ` ORDER BY sta.created_at DESC LIMIT 1`;
      return this.pg.queryOne<StudentTransportAssignment>(sql, params);
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        let q = getSupabaseClient()!
          .from('student_transport_assignments')
          .select('*')
          .eq('school_id', schoolId)
          .eq('student_user_id', studentUserId)
          .eq('status', 'ACTIVE')
          .is('deleted_at', null);
        if (academicSessionId) q = q.eq('academic_session_id', academicSessionId);
        const { data, error } = await q.maybeSingle();
        if (!error && data) return this.hydrateAssignment(schoolId, data as StudentTransportAssignment);
      } catch (err) {
        console.warn('[TransportRepository.findStudentActiveAssignment] Supabase error:', err);
      }
    }

    const matches = this.mem.findAll('student_transport_assignments', (a: StudentTransportAssignment) => {
      if (a.school_id !== schoolId || a.deleted_at || a.status !== 'ACTIVE') return false;
      if (a.student_user_id !== studentUserId) return false;
      if (academicSessionId && a.academic_session_id !== academicSessionId) return false;
      return true;
    }) as StudentTransportAssignment[];

    if (matches.length === 0) return null;
    return this.hydrateAssignment(schoolId, matches[0]);
  }

  async findAssignments(
    schoolId: string,
    filters?: AssignmentFilters,
    limit: number = 50,
    offset: number = 0
  ): Promise<{ data: StudentTransportAssignment[]; total: number }> {
    if (this.pg) {
      let where = 'WHERE sta.school_id = $1 AND sta.deleted_at IS NULL';
      const params: any[] = [schoolId];
      if (filters?.academicSessionId) {
        params.push(filters.academicSessionId);
        where += ` AND sta.academic_session_id = $${params.length}`;
      }
      if (filters?.locationId) {
        params.push(filters.locationId);
        where += ` AND sta.location_id = $${params.length}`;
      }
      if (filters?.routeId) {
        params.push(filters.routeId);
        where += ` AND sta.route_id = $${params.length}`;
      }
      if (filters?.vehicleId) {
        params.push(filters.vehicleId);
        where += ` AND sta.vehicle_id = $${params.length}`;
      }
      if (filters?.status) {
        params.push(filters.status);
        where += ` AND sta.status = $${params.length}`;
      }
      if (filters?.search) {
        params.push(`%${filters.search.toLowerCase()}%`);
        const idx = params.length;
        where += ` AND (LOWER(COALESCE(u.first_name,'')) LIKE $${idx} OR LOWER(COALESCE(u.last_name,'')) LIKE $${idx} OR LOWER(COALESCE(u.username,'')) LIKE $${idx} OR LOWER(COALESCE(sp.admission_number,'')) LIKE $${idx} OR LOWER(COALESCE(tr.route_name,'')) LIKE $${idx})`;
      }
      const cntRow = await this.pg.queryOne<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt
         FROM student_transport_assignments sta
         LEFT JOIN users u ON u.id = sta.student_user_id
         LEFT JOIN student_profiles sp ON sp.user_id = sta.student_user_id AND sp.school_id = sta.school_id
         LEFT JOIN transport_routes tr ON tr.id = sta.route_id
         ${where}`,
        params
      );
      const totalPG = Number(cntRow?.cnt || 0);
      const res = await this.pg.query<StudentTransportAssignment>(
        `SELECT sta.*,
           TO_CHAR(sta.start_date, 'YYYY-MM-DD') AS start_date,
           TO_CHAR(sta.end_date, 'YYYY-MM-DD') AS end_date,
           (to_jsonb(u) - 'password_hash') AS student,
           to_jsonb(sess) AS session,
           to_jsonb(loc) AS location,
           to_jsonb(tr) AS route,
           to_jsonb(ps) AS pickup_stop,
           to_jsonb(ds) AS drop_stop,
           to_jsonb(v) AS vehicle,
           COALESCE(cls.display_name, cls.name) AS class_name,
           sec.name AS section_name,
           COALESCE(sae.admission_number, sp.admission_number, u.username) AS admission_number,
           sae.roll_number AS roll_number
         FROM student_transport_assignments sta
         LEFT JOIN users u ON u.id = sta.student_user_id
         LEFT JOIN student_profiles sp ON sp.user_id = sta.student_user_id AND sp.school_id = sta.school_id
         LEFT JOIN academic_sessions sess ON sess.id = sta.academic_session_id
         LEFT JOIN locations loc ON loc.id = sta.location_id
         LEFT JOIN transport_routes tr ON tr.id = sta.route_id
         LEFT JOIN transport_route_stops ps ON ps.id = sta.pickup_stop_id
         LEFT JOIN transport_route_stops ds ON ds.id = sta.drop_stop_id
         LEFT JOIN vehicles v ON v.id = sta.vehicle_id
         LEFT JOIN LATERAL (
           SELECT e.class_id, e.section_id, e.admission_number, e.roll_number
           FROM student_academic_enrollments e
           WHERE e.school_id = sta.school_id AND e.student_user_id = sta.student_user_id AND e.academic_session_id = sta.academic_session_id AND e.deleted_at IS NULL
           ORDER BY (e.enrollment_status IN ('ENROLLED', 'ACTIVE')) DESC, e.created_at DESC
           LIMIT 1
         ) sae ON TRUE
         LEFT JOIN classes cls ON cls.id = sae.class_id
         LEFT JOIN sections sec ON sec.id = sae.section_id
         ${where}
         ORDER BY sta.created_at DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );
      return { data: res.rows, total: totalPG };
    }

    let list: StudentTransportAssignment[] = [];
    let totalCount = 0;

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        let q = getSupabaseClient()!
          .from('student_transport_assignments')
          .select('*', { count: 'exact' })
          .eq('school_id', schoolId)
          .is('deleted_at', null);

        if (filters?.academicSessionId) q = q.eq('academic_session_id', filters.academicSessionId);
        if (filters?.locationId) q = q.eq('location_id', filters.locationId);
        if (filters?.routeId) q = q.eq('route_id', filters.routeId);
        if (filters?.vehicleId) q = q.eq('vehicle_id', filters.vehicleId);
        if (filters?.status) q = q.eq('status', filters.status);

        q = q.order('created_at', { ascending: false }).range(offset, offset + limit - 1);
        const { data, error, count } = await q;
        if (!error && data) {
          list = data as StudentTransportAssignment[];
          totalCount = count || data.length;
        }
      } catch (err) {
        console.warn('[TransportRepository.findAssignments] Supabase fallback:', err);
      }
    }

    if (list.length === 0 && (!isSupabaseDatabaseActive() || !getSupabaseClient())) {
      const all = this.mem.findAll('student_transport_assignments', (a: StudentTransportAssignment) => {
        if (a.school_id !== schoolId || a.deleted_at) return false;
        if (filters?.academicSessionId && a.academic_session_id !== filters.academicSessionId) return false;
        if (filters?.locationId && a.location_id !== filters.locationId) return false;
        if (filters?.routeId && a.route_id !== filters.routeId) return false;
        if (filters?.vehicleId && a.vehicle_id !== filters.vehicleId) return false;
        if (filters?.status && a.status !== filters.status) return false;
        return true;
      }) as StudentTransportAssignment[];

      totalCount = all.length;
      list = all.slice(offset, offset + limit);
    }

    const hydrated = await Promise.all(list.map((a) => this.hydrateAssignment(schoolId, a)));
    return { data: hydrated, total: totalCount };
  }

  async findAssignmentLocationById(schoolId: string, id: string): Promise<string | null> {
    if (this.pg) {
      const row = await this.pg.queryOne<{ location_id: string }>(
        'SELECT location_id FROM student_transport_assignments WHERE school_id = $1 AND id = $2 AND deleted_at IS NULL',
        [schoolId, id]
      );
      return row?.location_id || null;
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      const { data, error } = await getSupabaseClient()!
        .from('student_transport_assignments')
        .select('location_id')
        .eq('school_id', schoolId)
        .eq('id', id)
        .is('deleted_at', null)
        .maybeSingle();
      if (error) throw error;
      return data?.location_id || null;
    }
    const assignment = this.mem.findById('student_transport_assignments', id) as StudentTransportAssignment | null;
    return assignment?.school_id === schoolId && !assignment.deleted_at ? assignment.location_id : null;
  }

  async createAssignment(data: Omit<StudentTransportAssignment, 'id' | 'created_at' | 'updated_at'>): Promise<StudentTransportAssignment> {
    if (this.pg) {
      const inserted = await this.pg.insert<StudentTransportAssignment>('student_transport_assignments', {
        school_id: data.school_id,
        academic_session_id: data.academic_session_id,
        location_id: data.location_id,
        student_user_id: data.student_user_id,
        route_id: data.route_id,
        pickup_stop_id: data.pickup_stop_id || null,
        drop_stop_id: data.drop_stop_id || null,
        vehicle_id: data.vehicle_id || null,
        start_date: data.start_date || new Date().toISOString().split('T')[0],
        end_date: data.end_date || null,
        status: data.status || 'ACTIVE',
        remarks: data.remarks || null,
        created_by: data.created_by || null,
      });
      return (await this.findStudentActiveAssignment(data.school_id, data.student_user_id, data.academic_session_id)) || inserted;
    }

    const record: StudentTransportAssignment = {
      ...data,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    this.mem.insert('student_transport_assignments', record);

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data: dbData, error } = await getSupabaseClient()!
          .from('student_transport_assignments')
          .insert(record)
          .select('*')
          .single();
        if (!error && dbData) return this.hydrateAssignment(record.school_id, dbData as StudentTransportAssignment);
      } catch (err) {
        console.warn('[TransportRepository.createAssignment] Supabase fallback:', err);
      }
    }

    return this.hydrateAssignment(record.school_id, record);
  }

  async closeAssignment(schoolId: string, id: string, endDate?: string): Promise<boolean> {
    const nowIso = new Date().toISOString();
    const end = endDate || nowIso.split('T')[0];

    if (this.pg) {
      const updated = await this.pg.execute(
        `UPDATE student_transport_assignments SET status = 'COMPLETED', end_date = $3::date, updated_at = NOW() WHERE school_id = $1 AND id = $2`,
        [schoolId, id, end]
      );
      return updated > 0;
    }

    this.mem.update('student_transport_assignments', id, {
      status: 'COMPLETED',
      end_date: end,
      updated_at: nowIso,
    });

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        await getSupabaseClient()!
          .from('student_transport_assignments')
          .update({ status: 'COMPLETED', end_date: end, updated_at: nowIso })
          .eq('school_id', schoolId)
          .eq('id', id);
      } catch (err) {
        console.warn('[TransportRepository.closeAssignment] Supabase error:', err);
      }
    }
    return true;
  }

  private async hydrateAssignment(schoolId: string, a: StudentTransportAssignment): Promise<StudentTransportAssignment> {
    const student = (this.mem.findById('users', a.student_user_id) as User) || undefined;
    const session = (this.mem.findById('academic_sessions', a.academic_session_id) as AcademicSession) || undefined;
    const location = (this.mem.findById('locations', a.location_id) as Location) || undefined;
    const route = (this.mem.findById('transport_routes', a.route_id) as TransportRoute) || undefined;
    const pickupStop = a.pickup_stop_id ? (this.mem.findById('transport_route_stops', a.pickup_stop_id) as TransportRouteStop) || undefined : undefined;
    const dropStop = a.drop_stop_id ? (this.mem.findById('transport_route_stops', a.drop_stop_id) as TransportRouteStop) || undefined : undefined;
    const vehicle = a.vehicle_id ? (this.mem.findById('vehicles', a.vehicle_id) as Vehicle) || undefined : undefined;

    // Resolve Class & Section name from student_academic_enrollments for the same session/student
    let className: string | undefined;
    let sectionName: string | undefined;
    let admissionNumber: string | undefined;
    let rollNumber: string | undefined;

    const enrollments = this.mem.findAll('student_academic_enrollments', (e: any) =>
      e.school_id === schoolId && e.student_user_id === a.student_user_id && e.academic_session_id === a.academic_session_id && !e.deleted_at
    );
    if (enrollments.length > 0) {
      const enr = enrollments[0];
      const cls = this.mem.findById('classes', enr.class_id) as any;
      const sec = this.mem.findById('sections', enr.section_id) as any;
      className = cls?.name;
      sectionName = sec?.name;
      admissionNumber = enr.admission_number || student?.username;
      rollNumber = enr.roll_number;
    }

    return {
      ...a,
      student,
      session,
      location,
      route,
      pickup_stop: pickupStop,
      drop_stop: dropStop,
      vehicle,
      class_name: className,
      section_name: sectionName,
      admission_number: admissionNumber,
      roll_number: rollNumber,
    };
  }

  // ======================================================================
  // 6. Daily Transport Trips
  // ======================================================================

  async findTrips(schoolId: string, filters?: TripFilters): Promise<TransportTrip[]> {
    if (this.pg) {
      let sql = `SELECT tt.*,
           TO_CHAR(tt.trip_date, 'YYYY-MM-DD') AS trip_date,
           to_jsonb(tr) AS route,
           to_jsonb(v) AS vehicle,
           (to_jsonb(u) - 'password_hash') AS driver,
           to_jsonb(loc) AS location,
           (SELECT COUNT(*)::int FROM student_transport_assignments sta WHERE sta.school_id = tt.school_id AND sta.route_id = tt.route_id AND sta.status = 'ACTIVE' AND sta.deleted_at IS NULL) AS student_count
         FROM transport_trips tt
         LEFT JOIN transport_routes tr ON tr.id = tt.route_id
         LEFT JOIN vehicles v ON v.id = tt.vehicle_id
         LEFT JOIN users u ON u.id = tt.driver_user_id
         LEFT JOIN locations loc ON loc.id = tt.location_id
         WHERE tt.school_id = $1`;
      const params: any[] = [schoolId];
      if (filters?.locationId) {
        params.push(filters.locationId);
        sql += ` AND tt.location_id = $${params.length}`;
      }
      if (filters?.tripDate) {
        params.push(filters.tripDate);
        sql += ` AND tt.trip_date = $${params.length}::date`;
      }
      if (filters?.routeId) {
        params.push(filters.routeId);
        sql += ` AND tt.route_id = $${params.length}`;
      }
      if (filters?.vehicleId) {
        params.push(filters.vehicleId);
        sql += ` AND tt.vehicle_id = $${params.length}`;
      }
      if (filters?.driverUserId) {
        params.push(filters.driverUserId);
        sql += ` AND tt.driver_user_id = $${params.length}`;
      }
      if (filters?.status) {
        params.push(filters.status);
        sql += ` AND tt.status = $${params.length}`;
      }
      sql += ` ORDER BY tt.created_at DESC`;
      const res = await this.pg.query<TransportTrip>(sql, params);
      return res.rows;
    }

    let list: TransportTrip[] = [];

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        let q = getSupabaseClient()!
          .from('transport_trips')
          .select('*')
          .eq('school_id', schoolId);

        if (filters?.locationId) q = q.eq('location_id', filters.locationId);
        if (filters?.tripDate) q = q.eq('trip_date', filters.tripDate);
        if (filters?.routeId) q = q.eq('route_id', filters.routeId);
        if (filters?.vehicleId) q = q.eq('vehicle_id', filters.vehicleId);
        if (filters?.driverUserId) q = q.eq('driver_user_id', filters.driverUserId);
        if (filters?.status) q = q.eq('status', filters.status);

        q = q.order('created_at', { ascending: false });
        const { data, error } = await q;
        if (!error && data) list = data as TransportTrip[];
      } catch (err) {
        console.warn('[TransportRepository.findTrips] Supabase fallback:', err);
      }
    }

    if (list.length === 0) {
      list = this.mem.findAll('transport_trips', (t: TransportTrip) => {
        if (t.school_id !== schoolId) return false;
        if (filters?.locationId && t.location_id !== filters.locationId) return false;
        if (filters?.tripDate && t.trip_date !== filters.tripDate) return false;
        if (filters?.routeId && t.route_id !== filters.routeId) return false;
        if (filters?.vehicleId && t.vehicle_id !== filters.vehicleId) return false;
        if (filters?.driverUserId && t.driver_user_id !== filters.driverUserId) return false;
        if (filters?.status && t.status !== filters.status) return false;
        return true;
      }) as TransportTrip[];
    }

    return Promise.all(list.map((t) => this.hydrateTrip(schoolId, t)));
  }

  async findTripById(schoolId: string, id: string): Promise<TransportTrip | null> {
    if (this.pg) {
      return this.pg.queryOne<TransportTrip>(
        `SELECT tt.*,
           TO_CHAR(tt.trip_date, 'YYYY-MM-DD') AS trip_date,
           to_jsonb(tr) AS route,
           to_jsonb(v) AS vehicle,
           (to_jsonb(u) - 'password_hash') AS driver,
           to_jsonb(loc) AS location,
           (SELECT COUNT(*)::int FROM student_transport_assignments sta WHERE sta.school_id = tt.school_id AND sta.route_id = tt.route_id AND sta.status = 'ACTIVE' AND sta.deleted_at IS NULL) AS student_count
         FROM transport_trips tt
         LEFT JOIN transport_routes tr ON tr.id = tt.route_id
         LEFT JOIN vehicles v ON v.id = tt.vehicle_id
         LEFT JOIN users u ON u.id = tt.driver_user_id
         LEFT JOIN locations loc ON loc.id = tt.location_id
         WHERE tt.school_id = $1 AND tt.id = $2
         LIMIT 1`,
        [schoolId, id]
      );
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('transport_trips')
          .select('*')
          .eq('school_id', schoolId)
          .eq('id', id)
          .maybeSingle();
        if (!error && data) return this.hydrateTrip(schoolId, data as TransportTrip);
      } catch (err) {
        console.warn('[TransportRepository.findTripById] Supabase error:', err);
      }
    }

    const item = this.mem.findById('transport_trips', id) as TransportTrip | null;
    if (!item || item.school_id !== schoolId) return null;
    return this.hydrateTrip(schoolId, item);
  }

  async createTrip(data: Omit<TransportTrip, 'id' | 'created_at' | 'updated_at'>): Promise<TransportTrip> {
    if (this.pg) {
      const inserted = await this.pg.insert<TransportTrip>('transport_trips', {
        school_id: data.school_id,
        location_id: data.location_id || null,
        trip_date: data.trip_date,
        route_id: data.route_id,
        vehicle_id: data.vehicle_id,
        driver_user_id: data.driver_user_id,
        trip_type: data.trip_type || 'PICKUP',
        scheduled_start_time: data.scheduled_start_time || null,
        scheduled_end_time: data.scheduled_end_time || null,
        status: data.status || 'SCHEDULED',
        notes: data.notes || null,
        created_by: data.created_by || null,
      });
      return (await this.findTripById(data.school_id, inserted.id)) || inserted;
    }

    const record: TransportTrip = {
      ...data,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    this.mem.insert('transport_trips', record);

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data: dbData, error } = await getSupabaseClient()!
          .from('transport_trips')
          .insert(record)
          .select('*')
          .single();
        if (!error && dbData) return this.hydrateTrip(record.school_id, dbData as TransportTrip);
      } catch (err) {
        console.warn('[TransportRepository.createTrip] Supabase fallback:', err);
      }
    }

    return this.hydrateTrip(record.school_id, record);
  }

  async updateTripStatus(
    schoolId: string,
    id: string,
    status: TransportTrip['status'],
    timestamps?: { actualStartAt?: string; actualEndAt?: string; notes?: string }
  ): Promise<TransportTrip | null> {
    const updates: any = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (timestamps?.actualStartAt) updates.actual_start_at = timestamps.actualStartAt;
    if (timestamps?.actualEndAt) updates.actual_end_at = timestamps.actualEndAt;
    if (timestamps?.notes) updates.notes = timestamps.notes;

    if (this.pg) {
      const clean: Record<string, any> = { status };
      if (timestamps?.actualStartAt) clean.actual_start_at = timestamps.actualStartAt;
      if (timestamps?.actualEndAt) clean.actual_end_at = timestamps.actualEndAt;
      if (timestamps?.notes) clean.notes = timestamps.notes;
      await this.pg.update('transport_trips', id, clean);
      return this.findTripById(schoolId, id);
    }

    this.mem.update('transport_trips', id, updates);

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      try {
        const { data, error } = await getSupabaseClient()!
          .from('transport_trips')
          .update(updates)
          .eq('school_id', schoolId)
          .eq('id', id)
          .select('*')
          .single();
        if (!error && data) return this.hydrateTrip(schoolId, data as TransportTrip);
      } catch (err) {
        console.warn('[TransportRepository.updateTripStatus] Supabase fallback:', err);
      }
    }

    const item = this.mem.findById('transport_trips', id) as TransportTrip | null;
    return item ? this.hydrateTrip(schoolId, item) : null;
  }

  private async hydrateTrip(schoolId: string, t: TransportTrip): Promise<TransportTrip> {
    const route = (this.mem.findById('transport_routes', t.route_id) as TransportRoute) || undefined;
    const vehicle = (this.mem.findById('vehicles', t.vehicle_id) as Vehicle) || undefined;
    const driver = (this.mem.findById('users', t.driver_user_id) as User) || undefined;
    const location = t.location_id ? (this.mem.findById('locations', t.location_id) as Location) || undefined : undefined;

    // Count students assigned to this route
    const assignments = this.mem.findAll('student_transport_assignments', (a: StudentTransportAssignment) =>
      a.school_id === schoolId && a.route_id === t.route_id && a.status === 'ACTIVE' && !a.deleted_at
    );

    return {
      ...t,
      route,
      vehicle,
      driver,
      location,
      student_count: assignments.length,
    };
  }

  // ======================================================================
  // 7. Dashboard KPIs & Reports
  // ======================================================================

  async getDashboardStats(schoolId: string, locationId?: string): Promise<TransportDashboardStats> {
    // 1. Vehicles count & status
    const allVehicles = this.pg
      ? (await this.findVehicles(schoolId, { locationId }, 2000, 0)).data
      : (this.mem.findAll('vehicles', (v: Vehicle) => {
          if (v.school_id !== schoolId || v.deleted_at) return false;
          if (locationId && v.location_id !== locationId) return false;
          return true;
        }) as Vehicle[]);

    const totalVehicles = allVehicles.length;
    const activeVehicles = allVehicles.filter((v) => v.status === 'ACTIVE').length;
    const inactiveVehicles = allVehicles.filter((v) => v.status === 'INACTIVE' || v.status === 'RETIRED').length;
    const maintenanceVehicles = allVehicles.filter((v) => v.status === 'MAINTENANCE').length;

    // Capacity sum
    const totalCapacity = allVehicles
      .filter((v) => v.status === 'ACTIVE')
      .reduce((sum, v) => sum + (v.capacity || 0), 0);

    // Document alerts calculation
    const now = new Date().getTime();
    let expiredCount = 0;
    let expiringSoonCount = 0;
    let validCount = 0;
    let maintenanceDueCount = 0;

    for (const v of allVehicles) {
      const dates = [v.insurance_expiry, v.fitness_expiry, v.permit_expiry, v.puc_expiry].filter(Boolean);
      for (const d of dates) {
        const diffDays = (new Date(d!).getTime() - now) / (1000 * 3600 * 24);
        if (diffDays < 0) expiredCount++;
        else if (diffDays <= 30) expiringSoonCount++;
        else validCount++;
      }

      if (v.next_service_due) {
        const diff = (new Date(v.next_service_due).getTime() - now) / (1000 * 3600 * 24);
        if (diff <= 14) maintenanceDueCount++;
      }
    }

    // 2. Routes
    const allRoutes = this.pg
      ? (await this.findRoutes(schoolId, { locationId }, 2000, 0)).data
      : (this.mem.findAll('transport_routes', (r: TransportRoute) => {
          if (r.school_id !== schoolId || r.deleted_at) return false;
          if (locationId && r.location_id !== locationId) return false;
          return true;
        }) as TransportRoute[]);

    const totalRoutes = allRoutes.length;
    const activeRoutes = allRoutes.filter((r) => r.status === 'ACTIVE').length;

    // 3. Students using transport
    const allAssignments = this.pg
      ? (await this.findAssignments(schoolId, { locationId, status: 'ACTIVE' }, 2000, 0)).data
      : this.mem.findAll('student_transport_assignments', (a: StudentTransportAssignment) => {
          if (a.school_id !== schoolId || a.deleted_at || a.status !== 'ACTIVE') return false;
          if (locationId && a.location_id !== locationId) return false;
          return true;
        });
    const studentsUsingTransport = allAssignments.length;
    const availableSeats = Math.max(0, totalCapacity - studentsUsingTransport);

    // 4. Today's Trips
    const todayStr = new Date().toISOString().split('T')[0];
    const todayTrips = this.pg
      ? await this.findTrips(schoolId, { locationId, tripDate: todayStr })
      : (this.mem.findAll('transport_trips', (t: TransportTrip) => {
          if (t.school_id !== schoolId) return false;
          if (locationId && t.location_id !== locationId) return false;
          return t.trip_date === todayStr;
        }) as TransportTrip[]);

    const todayTripsCount = todayTrips.length;
    const activeTripsCount = todayTrips.filter((t) => t.status === 'STARTED').length;

    return {
      total_vehicles: totalVehicles,
      active_vehicles: activeVehicles,
      inactive_vehicles: inactiveVehicles,
      maintenance_vehicles: maintenanceVehicles,
      total_routes: totalRoutes,
      active_routes: activeRoutes,
      students_using_transport: studentsUsingTransport,
      today_trips_count: todayTripsCount,
      active_trips_count: activeTripsCount,
      total_capacity: totalCapacity,
      available_seats: availableSeats,
      maintenance_due_count: maintenanceDueCount,
      document_alerts: {
        expired_count: expiredCount,
        expiring_soon_count: expiringSoonCount,
        valid_count: validCount,
      },
      gps_status_counts: {
        online: 0,
        offline: 0,
        not_configured: totalVehicles,
      },
    };
  }

  async getCapacityReport(schoolId: string, locationId?: string): Promise<TransportCapacityReportItem[]> {
    if (this.pg) {
      const vehicles = (await this.findVehicles(schoolId, { locationId }, 2000, 0)).data;
      return vehicles.map(v => ({
        vehicle_id: v.id,
        vehicle_number: v.vehicle_number,
        registration_number: v.registration_number,
        route_name: v.current_route?.route_name,
        route_code: v.current_route?.route_code,
        capacity: v.capacity || 0,
        assigned_students: v.assigned_student_count || 0,
        available_seats: v.available_seats ?? Math.max(0, (v.capacity || 0) - (v.assigned_student_count || 0)),
        utilization_percentage: v.utilization_percentage || 0,
        status: v.status,
      }));
    }

    const vehicles = this.mem.findAll('vehicles', (v: Vehicle) => {
      if (v.school_id !== schoolId || v.deleted_at) return false;
      if (locationId && v.location_id !== locationId) return false;
      return true;
    }) as Vehicle[];

    const result: TransportCapacityReportItem[] = [];

    for (const v of vehicles) {
      // Find route
      const routes = this.mem.findAll('transport_routes', (r: TransportRoute) =>
        r.school_id === schoolId && r.assigned_vehicle_id === v.id && !r.deleted_at
      ) as TransportRoute[];
      const r = routes[0];

      // Count assignments
      const assignments = this.mem.findAll('student_transport_assignments', (a: StudentTransportAssignment) => {
        const matchVehicle = a.vehicle_id === v.id || Boolean(r && a.route_id === r.id);
        return a.school_id === schoolId && matchVehicle && a.status === 'ACTIVE' && !a.deleted_at;
      });

      const assigned = assignments.length;
      const cap = v.capacity || 0;
      const avail = Math.max(0, cap - assigned);
      const util = cap > 0 ? Math.round((assigned / cap) * 100) : 0;

      result.push({
        vehicle_id: v.id,
        vehicle_number: v.vehicle_number,
        registration_number: v.registration_number,
        route_name: r?.route_name,
        route_code: r?.route_code,
        capacity: cap,
        assigned_students: assigned,
        available_seats: avail,
        utilization_percentage: util,
        status: v.status,
      });
    }

    return result;
  }
}

export const transportRepository = new TransportRepository();
