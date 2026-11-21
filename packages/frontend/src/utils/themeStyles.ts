// ========================================================================
// Shared Style Tokens & Helper Classes
// Centralized classes for Tables, Pagination, Checkboxes, Tabs, Cards & Links
// Madrasaqu Modern Bright Blue & Clean White Identity
// ========================================================================

export const tableStyles = {
  // Selected table row highlight
  rowSelected: 'bg-blue-50/80 hover:bg-blue-100/70 border-l-2 border-l-blue-600 transition-colors',
  // Standard table row
  rowDefault: 'hover:bg-slate-50/80 transition-colors',
  // Active table filter pill
  filterActive: 'bg-blue-50 border-blue-300 text-blue-900 font-semibold shadow-2xs',
  filterDefault: 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300',
  // Table pagination
  paginationActive: 'bg-blue-600 text-white font-semibold shadow-xs',
  paginationDefault: 'bg-white border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200',
  // Table checkbox / radio
  checkbox: 'rounded border-slate-300 text-blue-600 focus:ring-blue-500 accent-blue-600 cursor-pointer',
  radio: 'border-slate-300 text-blue-600 focus:ring-blue-500 accent-blue-600 cursor-pointer',
  // Primary Link
  link: 'text-blue-600 hover:text-blue-800 hover:underline font-medium transition-colors',
  // Active Section / Card highlight border
  cardHighlight: 'border-l-4 border-l-blue-600',
  // Tab Bar in Modules
  tabActive: 'border-blue-600 text-blue-700 font-semibold',
  tabInactive: 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300',
};
