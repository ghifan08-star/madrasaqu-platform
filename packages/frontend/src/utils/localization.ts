import { formatIndonesianDate } from './date.js';

export { formatIndonesianDate };

const STATUS_LABELS: Record<string, string> = {
  PAID: 'Lunas',
  PARTIALLY_PAID: 'Dibayar Sebagian',
  UNPAID: 'Belum Dibayar',
  OVERDUE: 'Jatuh Tempo',
  CANCELLED: 'Dibatalkan',
  ACTIVE: 'Aktif',
  INACTIVE: 'Nonaktif',
  DRAFT: 'Draf',
  PUBLISHED: 'Diterbitkan',
  SUBMITTED: 'Diajukan',
  ADMITTED: 'Diterima',
  REJECTED: 'Ditolak',
  UNDER_REVIEW: 'Sedang Ditinjau',
  SHORTLISTED: 'Masuk Daftar Pendek',
  ENROLLED: 'Terdaftar',
  WITHDRAWN: 'Mengundurkan Diri',
  TRANSFERRED: 'Pindah Rombel',
  PENDING: 'Menunggu',
  WAIVED: 'Dibebaskan',
  FULFILLED: 'Dipenuhi',
  RETURNED: 'Dikembalikan',
  ISSUED: 'Dipinjam',
  AVAILABLE: 'Tersedia',
  DISPOSED: 'Dihapuskan',
  OBSOLETE: 'Usang',
  UNDER_MAINTENANCE: 'Dalam Pemeliharaan',
  ASSIGNED: 'Ditugaskan',
  PRESENT: 'Hadir',
  ABSENT: 'Tidak Hadir',
  LATE: 'Terlambat',
  HALF_DAY: 'Setengah Hari',
  LEAVE: 'Izin / Cuti',
  EXEMPT: 'Dikecualikan',
  PASS: 'Lulus',
  FAIL: 'Tidak Lulus',
  WITHHELD: 'Ditahan',
  REFUNDED: 'Dikembalikan (Refund)',
  COMPLETED: 'Selesai',
  STARTED: 'Berlangsung',
  SCHEDULED: 'Terjadwal',
  RECEIVED: 'Diterima',
  PARTIALLY_RECEIVED: 'Diterima Sebagian',
  APPROVED: 'Disetujui',
  SENT: 'Terkirim',
  FAILED: 'Gagal',
  ARCHIVED: 'Diarsipkan',
};

const PAYMENT_MODE_LABELS: Record<string, string> = {
  CASH: 'Tunai',
  OTHER: 'Lainnya',
  BANK_TRANSFER: 'Transfer Bank',
  UPI: 'UPI',
  CHEQUE: 'Cek / Giro',
  CARD: 'Kartu Debit / Kredit',
  ONLINE: 'Pembayaran Daring',
  NEFT: 'Transfer Bank',
};

const GENDER_LABELS: Record<string, string> = {
  MALE: 'Laki-laki',
  FEMALE: 'Perempuan',
  OTHER: 'Lainnya',
};

const RELATIONSHIP_LABELS: Record<string, string> = {
  FATHER: 'Ayah',
  MOTHER: 'Ibu',
  GUARDIAN: 'Wali',
  UNCLE: 'Paman',
  AUNT: 'Bibi',
  SIBLING: 'Saudara Kandung',
  GRANDPARENT: 'Kakek / Nenek',
  OTHER: 'Lainnya',
};

const ENGLISH_TO_INDONESIAN_MONTHS: Record<string, string> = {
  January: 'Januari',
  February: 'Februari',
  March: 'Maret',
  April: 'April',
  May: 'Mei',
  June: 'Juni',
  July: 'Juli',
  August: 'Agustus',
  September: 'September',
  October: 'Oktober',
  November: 'November',
  December: 'Desember',
};

export function translateStatus(status?: string | null): string {
  if (!status) return '—';
  const key = status.trim().toUpperCase();
  return STATUS_LABELS[key] || status;
}

export function translatePaymentMode(mode?: string | null): string {
  if (!mode) return 'Tunai';
  const key = mode.trim().toUpperCase();
  return PAYMENT_MODE_LABELS[key] || mode;
}

export function translateGender(gender?: string | null): string {
  if (!gender) return '—';
  const key = gender.trim().toUpperCase();
  return GENDER_LABELS[key] || gender;
}

export function translateRelationship(relationship?: string | null): string {
  if (!relationship) return 'Wali';
  const key = relationship.trim().toUpperCase();
  return RELATIONSHIP_LABELS[key] || relationship;
}

export function translateBillingPeriod(period?: string | null): string {
  if (!period) return '—';
  let result = period;
  for (const [en, id] of Object.entries(ENGLISH_TO_INDONESIAN_MONTHS)) {
    if (result.includes(en)) {
      result = result.replace(new RegExp(`\\b${en}\\b`, 'g'), id);
    }
  }
  return result;
}

/** Format a timestamp into dd/MM/yyyy HH:mm (24-hour) respecting optional school IANA timezone. */
export function formatIndonesianDateTime(
  value: string | number | Date | null | undefined,
  timeZone?: string | null
): string {
  if (value == null || value === '') return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      ...(timeZone ? { timeZone } : {}),
    }).format(date);
  } catch {
    return formatIndonesianDate(date);
  }
}
