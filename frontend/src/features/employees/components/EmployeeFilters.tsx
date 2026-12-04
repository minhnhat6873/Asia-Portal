"use client";

import {
  ArrowDownUp,
  BriefcaseBusiness,
  Building2,
  RotateCcw,
  Search,
} from "lucide-react";
import { getEmployeeDepartmentLabel } from "@/components/ui/employee-department-options";
import { getEmployeeRankLabel } from "@/components/ui/employee-rank-options";
import EmployeeSelectFilter from "@/components/ui/EmployeeSelectFilter";

interface EmployeeFiltersProps {
  search: string;
  department: string;
  rank: string;
  departments: string[];
  ranks: string[];
  highRankFirst: boolean;
  onSearchChange: (value: string) => void;
  onDepartmentChange: (value: string) => void;
  onRankChange: (value: string) => void;
  onToggleSort: () => void;
  onClearFilters: () => void;
}

export default function EmployeeFilters({
  search,
  department,
  rank,
  departments,
  ranks,
  highRankFirst,
  onSearchChange,
  onDepartmentChange,
  onRankChange,
  onToggleSort,
  onClearFilters,
}: EmployeeFiltersProps) {
  return (
    // Phones: search and both lists full width, the two buttons side by side.
    // sm (576px): the lists side by side. lg (992px): lists and buttons in one row. xl (1200px): everything in one row.
    <form onSubmit={(event) => event.preventDefault()} className="grid grid-cols-2 items-stretch gap-2.5 sm:gap-3 lg:grid-cols-4 xl:grid-cols-[minmax(0,1fr)_240px_240px_auto_auto]">
      <label className="col-span-2 flex min-h-12 min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white py-1.5 pl-3 pr-1.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] transition-colors focus-within:border-[#16894a] sm:pl-4 lg:col-span-4 xl:col-span-1 xl:min-h-14">
        <Search size={20} className="shrink-0 text-[#08723d]" />
        <input type="search" value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Tìm theo mã nhân viên hoặc họ tên..." className="min-w-0 flex-1 bg-transparent py-2.5 text-xs text-slate-800 outline-none placeholder:text-slate-400 sm:py-3 sm:text-sm" />
      </label>
      <EmployeeSelectFilter singleLine className="col-span-2 sm:col-span-1" value={department} options={departments} onChange={onDepartmentChange} label="phòng ban" icon={Building2} iconClass="bg-green-100 text-[#08723d]" getOptionLabel={(option) => option.startsWith("Tất cả") ? option : getEmployeeDepartmentLabel(option)} />
      <EmployeeSelectFilter singleLine className="col-span-2 sm:col-span-1" value={rank} options={ranks} onChange={onRankChange} label="cấp bậc" icon={BriefcaseBusiness} iconClass="bg-blue-50 text-blue-700" getOptionLabel={(option) => option.startsWith("Tất cả") ? option : getEmployeeRankLabel(option)} />
      <button type="button" onClick={onToggleSort} className="col-span-1 inline-flex min-h-12 whitespace-nowrap items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-600 shadow-[0_2px_8px_rgba(15,23,42,0.04)] transition-colors hover:border-[#16894a] hover:text-[#08723d] sm:px-5 sm:py-3 sm:text-sm xl:min-h-14">
        <ArrowDownUp size={17} className="shrink-0 text-[#08723d]" />{highRankFirst ? "Cấp cao trước" : "Cấp thấp trước"}<span className="sr-only">Đổi thứ tự cấp bậc</span>
      </button>
        <button type="button" onClick={onClearFilters} className="col-span-1 inline-flex min-h-12 whitespace-nowrap items-center justify-center gap-2 rounded-xl border border-green-100 bg-green-50 px-3 py-2.5 text-xs font-bold text-[#08723d] shadow-[0_2px_8px_rgba(15,73,45,0.06)] transition-colors hover:bg-green-100 sm:px-5 sm:py-3 sm:text-sm xl:min-h-14">
          <RotateCcw size={17} className="shrink-0" /> Xóa tất cả bộ lọc
        </button>
    </form>
  );
}
