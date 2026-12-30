"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell, getCachedUser } from "@/components/AppShell";
import { formatCurrency, MoneyCell } from "@/components/MoneyCell";
import {
  CalendarCheck,
  FileText,
  Printer,
  Save,
  Search,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";

interface SalaryEmployee {
  id: string;
  name: string;
  designation: string;
  salaryType: "MONTHLY" | "DAILY";
  baseRate: string;
}

interface DailyEntry {
  id: string;
  date: string;
  status: "PRESENT" | "HALF" | "ABSENT" | "OFF";
  da: string;
  advance: string;
  note: string;
}

interface StatementRow {
  employeeId: string;
  name: string;
  designation: string;
  salaryType: "MONTHLY" | "DAILY";
  baseRate: string;
  presentCount: number;
  halfCount: number;
  absentCount: number;
  offCount: number;
  basicPay: string;
  totalDa: string;
  totalAdvance: string;
  netPay: string;
  entries: DailyEntry[];
}

interface StatementResponse {
  month: string;
  daysInMonth: number;
  summary: {
    employeeCount: number;
    totalBasic: string;
    totalDa: string;
    totalAdvance: string;
    totalNetPay: string;
  };
  rows: StatementRow[];
}

export default function DriverSalaryPage() {
  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);
  const user = getCachedUser();
  const isAdmin = user?.role === "ADMIN";

  const [employees, setEmployees] = useState<SalaryEmployee[]>([]);
  const [statement, setStatement] = useState<StatementResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [month, setMonth] = useState(currentMonth);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [filterEmpId, setFilterEmpId] = useState("");
  const [search, setSearch] = useState("");

  // Daily Quick Entry form
  const [empId, setEmpId] = useState("");
  const [date, setDate] = useState(today);
  const [status, setStatus] = useState<"PRESENT" | "HALF" | "ABSENT" | "OFF">("PRESENT");
  const [da, setDa] = useState("0");
  const [advance, setAdvance] = useState("0");
  const [note, setNote] = useState("");
  const [savingEntry, setSavingEntry] = useState(false);
  const [entryMsg, setEntryMsg] = useState<string | null>(null);
  const [entryErr, setEntryErr] = useState<string | null>(null);

  // Add Employee Modal
  const [addOpen, setAddOpen] = useState(false);
  const [newEmpName, setNewEmpName] = useState("");
  const [newEmpDesig, setNewEmpDesig] = useState("Driver");
  const [newEmpType, setNewEmpType] = useState<"MONTHLY" | "DAILY">("MONTHLY");
  const [newEmpRate, setNewEmpRate] = useState("");
  const [savingEmp, setSavingEmp] = useState(false);
  const [empErr, setEmpErr] = useState<string | null>(null);

  // Salary Slip & Details Modals
  const [slipRow, setSlipRow] = useState<StatementRow | null>(null);
  const [detailRow, setDetailRow] = useState<StatementRow | null>(null);

  const loadEmployees = useCallback(async () => {
    const res = await fetch("/api/salary/employees");
    if (res.ok) {
      const data = await res.json();
      const list: SalaryEmployee[] = data.employees || [];
      setEmployees(list);
      if (list.length > 0) setEmpId((prev) => prev || list[0].id);
    }
  }, []);

  const loadStatement = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ month });
      if (fromDate) qs.set("fromDate", fromDate);
      if (toDate) qs.set("toDate", toDate);
      if (filterEmpId) qs.set("employeeId", filterEmpId);
      if (search.trim()) qs.set("search", search.trim());
      const res = await fetch(`/api/salary/statement?${qs.toString()}`);
      if (res.ok) {
        const data: StatementResponse = await res.json();
        setStatement(data);
        if (detailRow) {
          const updated = data.rows.find((r) => r.employeeId === detailRow.employeeId);
          setDetailRow(updated || null);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [month, fromDate, toDate, filterEmpId, search, detailRow]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  useEffect(() => {
    loadStatement();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, fromDate, toDate, filterEmpId, search]);

  async function handleSaveEntry(e: React.FormEvent) {
    e.preventDefault();
    if (savingEntry) return;
    setEntryErr(null);
    setEntryMsg(null);
    if (!empId) {
      setEntryErr("Please select an employee.");
      return;
    }
    setSavingEntry(true);
    try {
      const res = await fetch("/api/salary/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: empId,
          date,
          status,
          da,
          advance,
          note,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEntryErr(json.error || "Failed to save attendance entry.");
        return;
      }
      setEntryMsg("Daily attendance & DA entry saved.");
      setDa("0");
      setAdvance("0");
      setNote("");
      await loadStatement();
    } finally {
      setSavingEntry(false);
    }
  }

  async function handleAddEmployee(e: React.FormEvent) {
    e.preventDefault();
    setEmpErr(null);
    setSavingEmp(true);
    try {
      const res = await fetch("/api/salary/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newEmpName,
          designation: newEmpDesig,
          salaryType: newEmpType,
          baseRate: newEmpRate,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEmpErr(json.error || "Failed to add employee.");
        return;
      }
      setAddOpen(false);
      setNewEmpName("");
      setNewEmpRate("");
      await loadEmployees();
      await loadStatement();
    } finally {
      setSavingEmp(false);
    }
  }

  async function handleDeleteEntry(entryId: string) {
    if (!window.confirm("Delete this attendance/DA entry?")) return;
    const res = await fetch(`/api/salary/entries/${entryId}`, { method: "DELETE" });
    if (res.ok) {
      await loadStatement();
    }
  }

  const s = statement?.summary;

  return (
    <AppShell
      title="Driver & staff salary"
      subtitle="Daily attendance, DA register, advance deductions & monthly salary slips"
    >
      <div className="space-y-5">
        {/* Top Plum Banner */}
        <div className="rounded-[var(--radius-panel)] bg-[var(--color-sidebar)] border border-[var(--color-sidebar)] border-t-4 border-t-[var(--color-accent)] text-white px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[var(--radius-control)] bg-white/10 border border-white/15 flex items-center justify-center">
              <Users className="w-5 h-5 text-[var(--color-accent)]" />
            </div>
            <div>
              <div className="text-sm font-semibold">Shree Travels — Staff Salary &amp; Daily DA Register</div>
              <div className="text-[11px] text-[var(--color-sidebar-text)]">
                Pro-rated monthly &amp; daily attendance salary with live DA and advance tracking
              </div>
            </div>
          </div>

          <div className="no-print flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEmpErr(null);
                setAddOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] bg-white/10 hover:bg-white/20 text-white text-xs font-medium border border-white/15"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add employee</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Generate salary</span>
            </button>
          </div>
        </div>

        {/* Daily Quick Entry */}
        <form onSubmit={handleSaveEntry} className="no-print panel-card overflow-hidden">
          <div className="bg-[var(--color-sidebar)] text-white px-5 py-2.5 flex items-center gap-2 text-xs font-semibold">
            <CalendarCheck className="w-4 h-4 text-[var(--color-accent)]" />
            <span>Daily attendance, DA &amp; advance (Daily quick entry)</span>
          </div>

          <div className="p-5 space-y-3.5">
            {entryErr && (
              <div className="p-2.5 rounded-[var(--radius-control)] border border-[var(--color-money-negative)]/30 bg-[var(--color-page)] text-[var(--color-money-negative)] text-xs">
                {entryErr}
              </div>
            )}
            {entryMsg && (
              <div className="p-2.5 rounded-[var(--radius-control)] border border-[var(--color-money-positive)]/30 bg-[var(--color-page)] text-[var(--color-money-positive)] text-xs">
                {entryMsg}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-[var(--color-text)] mb-1">
                  Select employee <span className="text-[var(--color-money-negative)]">*</span>
                </label>
                <select
                  value={empId}
                  onChange={(e) => setEmpId(e.target.value)}
                  required
                  className="input-control w-full px-3 py-2 text-xs"
                >
                  <option value="">Select employee...</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.designation})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[var(--color-text)] mb-1">
                  Date <span className="text-[var(--color-money-negative)]">*</span>
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="input-control w-full px-3 py-2 text-xs"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-[var(--color-text)] mb-1">
                  Attendance status <span className="text-[var(--color-money-negative)]">*</span>
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { key: "PRESENT", label: "P Present" },
                    { key: "HALF", label: "H Half" },
                    { key: "ABSENT", label: "A Absent" },
                    { key: "OFF", label: "Off" },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setStatus(opt.key as typeof status)}
                      className={`py-2 px-1.5 rounded-[var(--radius-control)] text-[11px] font-semibold border transition-colors ${
                        status === opt.key
                          ? "bg-[var(--color-money-positive)] text-white border-[var(--color-money-positive)]"
                          : "bg-[var(--color-card)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-page)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[var(--color-primary)] mb-1">
                  DA allowance (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={da}
                  onChange={(e) => setDa(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  className="input-control w-full px-3 py-2 text-xs tabular-nums"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[var(--color-money-negative)] mb-1">
                  Advance / loan (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={advance}
                  onChange={(e) => setAdvance(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  className="input-control w-full px-3 py-2 text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Trip / note (e.g. Pune-Mumbai, Shirdi Trip, Cash advance...)"
                className="input-control flex-1 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={savingEntry}
                className="btn-primary inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-semibold disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingEntry ? "Saving..." : "Save entry"}</span>
              </button>
            </div>
          </div>
        </form>

        {/* Statement Filter Bar */}
        <div className="no-print panel-card p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--color-text)]">
              Driver-wise statement
            </h2>
            <p className="text-[11px] text-[var(--color-text-muted)]">
              Monthly salary, DA, and advance deduction statement for selected month
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="month"
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setFromDate("");
                setToDate("");
              }}
              className="input-control px-2.5 py-1.5"
              title="Filter by month"
            />
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="input-control px-2.5 py-1.5"
              title="From date"
            />
            <span className="text-[var(--color-text-muted)]">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="input-control px-2.5 py-1.5"
              title="To date"
            />
            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                }}
                className="btn-outlined px-2 py-1.5 text-[11px]"
              >
                Clear dates
              </button>
            )}
            <select
              value={filterEmpId}
              onChange={(e) => setFilterEmpId(e.target.value)}
              className="input-control px-2.5 py-1.5"
            >
              <option value="">All employees</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute left-2.5 top-2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name..."
                className="input-control pl-8 pr-3 py-1.5"
              />
            </div>
          </div>
        </div>

        {/* 5 KPI Summary Cards */}
        {s && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            <div className="panel-card p-4">
              <div className="text-xs text-[var(--color-text-muted)]">Employees</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-[var(--color-text)]">
                {s.employeeCount}
              </div>
            </div>
            <div className="panel-card p-4">
              <div className="text-xs text-[var(--color-text-muted)]">Total basic</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-[var(--color-text)]">
                {formatCurrency(s.totalBasic)}
              </div>
            </div>
            <div className="panel-card p-4">
              <div className="text-xs text-[var(--color-text-muted)]">Total DA</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-[var(--color-primary)]">
                {formatCurrency(s.totalDa)}
              </div>
            </div>
            <div className="panel-card p-4">
              <div className="text-xs text-[var(--color-text-muted)]">Advance deduction</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-[var(--color-money-negative)]">
                {formatCurrency(s.totalAdvance)}
              </div>
            </div>
            <div className="rounded-[var(--radius-panel)] bg-[var(--color-sidebar)] border border-[var(--color-sidebar)] border-t-4 border-t-[var(--color-accent)] p-4 text-white">
              <div className="text-xs text-[var(--color-sidebar-text)]">Net payable</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-white">
                {formatCurrency(s.totalNetPay)}
              </div>
            </div>
          </div>
        )}

        {/* Driver-wise Statement Table */}
        <div className="panel-card overflow-clip">
          <div>
            <table className="w-full text-xs table-light sticky-page-table">
              <thead>
                <tr>
                  <th className="px-3 py-2.5 text-left">Employee name</th>
                  <th className="px-3 py-2.5 text-center">Attendance (P / H / A)</th>
                  <th className="px-3 py-2.5 text-right">Basic pay</th>
                  <th className="px-3 py-2.5 text-right">Total DA</th>
                  <th className="px-3 py-2.5 text-right">Advance</th>
                  <th className="px-3 py-2.5 text-right">Net salary</th>
                  <th className="no-print px-3 py-2.5 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[var(--color-text-muted)]">
                      Calculating salary statement...
                    </td>
                  </tr>
                ) : !statement || statement.rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[var(--color-text-muted)]">
                      No employees found. Click &ldquo;Add employee&rdquo; above to get started.
                    </td>
                  </tr>
                ) : (
                  statement.rows.map((r) => (
                    <tr key={r.employeeId}>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-[var(--color-text)]">{r.name}</div>
                        <div className="text-[11px] text-[var(--color-text-muted)]">
                          {r.designation} •{" "}
                          {r.salaryType === "MONTHLY"
                            ? `Monthly ${formatCurrency(r.baseRate)}`
                            : `${formatCurrency(r.baseRate)}/day`}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap space-x-1">
                        <span className="px-1.5 py-0.5 rounded bg-[var(--color-page)] border border-[var(--color-border)] text-[var(--color-money-positive)] font-semibold text-[11px]">
                          {r.presentCount}P
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[var(--color-page)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold text-[11px]">
                          {r.halfCount}H
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[var(--color-page)] border border-[var(--color-border)] text-[var(--color-money-negative)] font-semibold text-[11px]">
                          {r.absentCount}A
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium">
                        <MoneyCell value={r.basicPay} showCurrency />
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium text-[var(--color-primary)]">
                        <MoneyCell value={r.totalDa} showCurrency />
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium text-[var(--color-money-negative)]">
                        <MoneyCell value={r.totalAdvance} showCurrency />
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold">
                        <MoneyCell value={r.netPay} highlightSign showCurrency />
                      </td>
                      <td className="no-print px-3 py-2.5 text-center whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => setSlipRow(r)}
                          className="btn-primary px-2.5 py-1 text-[11px] font-medium"
                        >
                          Salary slip
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailRow(r)}
                          className="btn-outlined px-2.5 py-1 text-[11px] font-medium"
                        >
                          Details
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Add Employee Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="panel-card max-w-md w-full overflow-hidden">
            <div className="bg-[var(--color-sidebar)] text-white px-5 py-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Add salary employee</h3>
              <button onClick={() => setAddOpen(false)}>✕</button>
            </div>
            <form onSubmit={handleAddEmployee} className="p-5 space-y-3 text-xs">
              {empErr && (
                <div className="p-2.5 rounded-[var(--radius-control)] border border-[var(--color-money-negative)]/30 bg-[var(--color-page)] text-[var(--color-money-negative)]">
                  {empErr}
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">Full name *</label>
                <input
                  type="text"
                  value={newEmpName}
                  onChange={(e) => setNewEmpName(e.target.value)}
                  required
                  placeholder="e.g. Rajesh Patil"
                  className="input-control w-full px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Designation</label>
                  <select
                    value={newEmpDesig}
                    onChange={(e) => setNewEmpDesig(e.target.value)}
                    className="input-control w-full px-3 py-2"
                  >
                    <option value="Driver">Driver</option>
                    <option value="Supervisor">Supervisor</option>
                    <option value="Office Staff">Office Staff</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Salary type</label>
                  <select
                    value={newEmpType}
                    onChange={(e) => setNewEmpType(e.target.value as "MONTHLY" | "DAILY")}
                    className="input-control w-full px-3 py-2"
                  >
                    <option value="MONTHLY">Monthly salary</option>
                    <option value="DAILY">Daily wage</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  {newEmpType === "MONTHLY" ? "Monthly salary (₹) *" : "Daily rate (₹) *"}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={newEmpRate}
                  onChange={(e) => setNewEmpRate(e.target.value)}
                  required
                  placeholder={newEmpType === "MONTHLY" ? "15000" : "600"}
                  className="input-control w-full px-3 py-2 tabular-nums"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="btn-outlined px-3 py-1.5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEmp}
                  className="btn-primary px-4 py-1.5 font-semibold disabled:opacity-50"
                >
                  {savingEmp ? "Saving..." : "Save employee"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Salary Slip Modal */}
      {slipRow && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="panel-card max-w-md w-full overflow-hidden">
            <div className="bg-[var(--color-sidebar)] text-white px-5 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[var(--color-accent)]" />
                <h3 className="text-sm font-semibold">Salary slip — {statement?.month}</h3>
              </div>
              <button onClick={() => setSlipRow(null)}>✕</button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="pb-2 border-b border-[var(--color-border)]">
                <div className="text-sm font-bold text-[var(--color-text)]">{slipRow.name}</div>
                <div className="text-[var(--color-text-muted)]">
                  {slipRow.designation} •{" "}
                  {slipRow.salaryType === "MONTHLY"
                    ? `Monthly ${formatCurrency(slipRow.baseRate)}`
                    : `${formatCurrency(slipRow.baseRate)}/day`}
                </div>
              </div>
              <div className="space-y-1.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">Attendance</span>
                  <span className="font-semibold">
                    {slipRow.presentCount} Present, {slipRow.halfCount} Half, {slipRow.absentCount} Absent
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">Basic pay</span>
                  <span className="font-semibold">{formatCurrency(slipRow.basicPay)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">Total DA (+)</span>
                  <span className="font-semibold text-[var(--color-money-positive)]">
                    {formatCurrency(slipRow.totalDa)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">Advance deduction (−)</span>
                  <span className="font-semibold text-[var(--color-money-negative)]">
                    {formatCurrency(slipRow.totalAdvance)}
                  </span>
                </div>
                <div className="pt-2 border-t border-[var(--color-border)] flex justify-between text-sm font-bold">
                  <span>Net payable</span>
                  <MoneyCell value={slipRow.netPay} highlightSign showCurrency />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn-outlined inline-flex items-center gap-1 px-3 py-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSlipRow(null)}
                  className="btn-primary px-4 py-1.5 font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Daily Details Modal */}
      {detailRow && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="panel-card max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="bg-[var(--color-sidebar)] text-white px-5 py-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                Daily attendance &amp; DA log — {detailRow.name} ({statement?.month})
              </h3>
              <button onClick={() => setDetailRow(null)}>✕</button>
            </div>
            <div className="p-4 overflow-y-auto flex-1">
              {detailRow.entries.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--color-text-muted)]">
                  No attendance entries recorded for this month.
                </div>
              ) : (
                <table className="w-full text-xs table-light">
                  <thead>
                    <tr>
                      <th className="px-2.5 py-2 text-left">Date</th>
                      <th className="px-2.5 py-2 text-center">Status</th>
                      <th className="px-2.5 py-2 text-right">DA</th>
                      <th className="px-2.5 py-2 text-right">Advance</th>
                      <th className="px-2.5 py-2 text-left">Note</th>
                      {isAdmin && <th className="px-2.5 py-2 text-center">Del</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {detailRow.entries.map((e) => (
                      <tr key={e.id}>
                        <td className="px-2.5 py-2 whitespace-nowrap">{e.date}</td>
                        <td className="px-2.5 py-2 text-center font-semibold">{e.status}</td>
                        <td className="px-2.5 py-2 text-right">
                          <MoneyCell value={e.da} showCurrency />
                        </td>
                        <td className="px-2.5 py-2 text-right text-[var(--color-money-negative)]">
                          <MoneyCell value={e.advance} showCurrency />
                        </td>
                        <td className="px-2.5 py-2 text-[var(--color-text-muted)]">
                          {e.note || "—"}
                        </td>
                        {isAdmin && (
                          <td className="px-2.5 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteEntry(e.id)}
                              className="p-1 text-[var(--color-money-negative)] hover:bg-[var(--color-page)] rounded"
                              title="Delete entry"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
