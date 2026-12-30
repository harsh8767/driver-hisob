import type { Request, Response } from "express";
import Decimal from "decimal.js";
import { prisma } from "../config/prisma";
import { handleApiError, requireAuth } from "../middleware/auth";
import {
  createSalaryAttendanceSchema,
  createSalaryEmployeeSchema,
} from "../validators/schemas";
import { writeAuditLog } from "../services/audit.service";
import { toDecimal } from "../services/ledger.service";

export async function listSalaryEmployees(req: Request, res: Response) {
  try {
    await requireAuth(req, ["ADMIN", "BPO"]);
    const employees = await prisma.salaryEmployee.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    });
    return res.json({
      employees: employees.map((e) => ({
        ...e,
        baseRate: e.baseRate.toString(),
      })),
    });
  } catch (error) {
    return handleApiError(res, error);
  }
}

export async function createSalaryEmployee(req: Request, res: Response) {
  try {
    const ctx = await requireAuth(req, ["ADMIN", "BPO"]);
    const parsed = createSalaryEmployeeSchema.parse(req.body);
    const rate = toDecimal(parsed.baseRate);

    const employee = await prisma.$transaction(async (tx) => {
      const created = await tx.salaryEmployee.create({
        data: {
          name: parsed.name,
          designation: parsed.designation,
          salaryType: parsed.salaryType,
          baseRate: rate.toFixed(2),
        },
      });

      await writeAuditLog(tx, {
        userId: ctx.user.id,
        userName: ctx.user.name,
        userRole: ctx.user.role,
        action: "CREATE",
        entityType: "SalaryEmployee",
        entityId: created.id,
        updatedValues: {
          name: created.name,
          designation: created.designation,
          salaryType: created.salaryType,
          baseRate: rate.toFixed(2),
        },
      });

      return created;
    });

    return res.status(201).json({
      employee: { ...employee, baseRate: employee.baseRate.toString() },
    });
  } catch (error) {
    return handleApiError(res, error);
  }
}

export async function getSalaryStatement(req: Request, res: Response) {
  try {
    await requireAuth(req, ["ADMIN", "BPO"]);

    const now = new Date();
    const defaultMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const monthParam = ((req.query.month as string | undefined) || defaultMonth).trim();
    const fromDateParam = (req.query.fromDate as string | undefined)?.trim();
    const toDateParam = (req.query.toDate as string | undefined)?.trim();
    const employeeId = (req.query.employeeId as string | undefined)?.trim();
    const search = (req.query.search as string | undefined)?.trim().toLowerCase();

    const [y, m] = /^\d{4}-\d{2}$/.test(monthParam)
      ? monthParam.split("-").map(Number)
      : [now.getUTCFullYear(), now.getUTCMonth() + 1];

    const startDate =
      fromDateParam && /^\d{4}-\d{2}-\d{2}$/.test(fromDateParam)
        ? new Date(`${fromDateParam}T00:00:00.000Z`)
        : new Date(Date.UTC(y, m - 1, 1));
    const endDate =
      toDateParam && /^\d{4}-\d{2}-\d{2}$/.test(toDateParam)
        ? new Date(`${toDateParam}T00:00:00.000Z`)
        : new Date(Date.UTC(y, m, 0));

    const daysInMonth = new Date(
      Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth() + 1, 0)
    ).getUTCDate();

    const employees = await prisma.salaryEmployee.findMany({
      where: {
        isActive: true,
        ...(employeeId ? { id: employeeId } : {}),
      },
      include: {
        attendance: {
          where: { date: { gte: startDate, lte: endDate } },
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        },
      },
      orderBy: { name: "asc" },
    });

    const filtered = search
      ? employees.filter(
          (e) =>
            e.name.toLowerCase().includes(search) ||
            e.designation.toLowerCase().includes(search)
        )
      : employees;

    let sumBasic = new Decimal(0);
    let sumDa = new Decimal(0);
    let sumAdvance = new Decimal(0);
    let sumNet = new Decimal(0);

    const rows = filtered.map((emp) => {
      let presentCount = 0;
      let halfCount = 0;
      let absentCount = 0;
      let offCount = 0;
      let daTotal = new Decimal(0);
      let advTotal = new Decimal(0);

      for (const a of emp.attendance) {
        if (a.status === "PRESENT") presentCount += 1;
        else if (a.status === "HALF") halfCount += 1;
        else if (a.status === "ABSENT") absentCount += 1;
        else offCount += 1;

        daTotal = daTotal.plus(a.da.toString());
        advTotal = advTotal.plus(a.advance.toString());
      }

      const effectiveDays = new Decimal(presentCount).plus(new Decimal(halfCount).times(0.5));
      const baseRate = new Decimal(emp.baseRate.toString());
      const basicPay =
        emp.salaryType === "MONTHLY"
          ? baseRate.div(daysInMonth).times(effectiveDays).toDecimalPlaces(0)
          : baseRate.times(effectiveDays).toDecimalPlaces(0);

      const netPay = basicPay.plus(daTotal).minus(advTotal).toDecimalPlaces(2);

      sumBasic = sumBasic.plus(basicPay);
      sumDa = sumDa.plus(daTotal);
      sumAdvance = sumAdvance.plus(advTotal);
      sumNet = sumNet.plus(netPay);

      return {
        employeeId: emp.id,
        name: emp.name,
        designation: emp.designation,
        salaryType: emp.salaryType,
        baseRate: emp.baseRate.toString(),
        presentCount,
        halfCount,
        absentCount,
        offCount,
        basicPay: basicPay.toFixed(0),
        totalDa: daTotal.toFixed(2),
        totalAdvance: advTotal.toFixed(2),
        netPay: netPay.toFixed(2),
        entries: emp.attendance.map((a) => ({
          id: a.id,
          date: a.date.toISOString().slice(0, 10),
          status: a.status,
          da: a.da.toString(),
          advance: a.advance.toString(),
          note: a.note || "",
        })),
      };
    });

    return res.json({
      month: `${y}-${String(m).padStart(2, "0")}`,
      daysInMonth,
      summary: {
        employeeCount: rows.length,
        totalBasic: sumBasic.toFixed(0),
        totalDa: sumDa.toFixed(2),
        totalAdvance: sumAdvance.toFixed(2),
        totalNetPay: sumNet.toFixed(2),
      },
      rows,
    });
  } catch (error) {
    return handleApiError(res, error);
  }
}

export async function createSalaryEntry(req: Request, res: Response) {
  try {
    const ctx = await requireAuth(req, ["ADMIN", "BPO"]);
    const parsed = createSalaryAttendanceSchema.parse(req.body);

    const emp = await prisma.salaryEmployee.findUnique({
      where: { id: parsed.employeeId },
    });
    if (!emp) {
      return res.status(404).json({ error: "Employee not found" });
    }

    const da = toDecimal(parsed.da);
    const advance = toDecimal(parsed.advance);

    const created = await prisma.$transaction(async (tx) => {
      const record = await tx.salaryAttendance.create({
        data: {
          employeeId: parsed.employeeId,
          date: new Date(`${parsed.date}T00:00:00.000Z`),
          status: parsed.status,
          da: da.toFixed(2),
          advance: advance.toFixed(2),
          note: parsed.note?.trim() || null,
          createdById: ctx.user.id,
        },
      });

      await writeAuditLog(tx, {
        userId: ctx.user.id,
        userName: ctx.user.name,
        userRole: ctx.user.role,
        action: "CREATE",
        entityType: "SalaryAttendance",
        entityId: record.id,
        updatedValues: {
          employeeName: emp.name,
          date: parsed.date,
          status: parsed.status,
          da: da.toFixed(2),
          advance: advance.toFixed(2),
        },
      });

      return record;
    });

    return res.status(201).json({
      entry: {
        ...created,
        date: created.date.toISOString().slice(0, 10),
      },
    });
  } catch (error) {
    return handleApiError(res, error);
  }
}

export async function deleteSalaryEntry(req: Request, res: Response) {
  try {
    const ctx = await requireAuth(req, ["ADMIN"]);
    const id = String(req.params.id);

    const existing = await prisma.salaryAttendance.findUnique({
      where: { id },
      include: { employee: { select: { name: true } } },
    });
    if (!existing) {
      return res.status(404).json({ error: "Salary attendance entry not found" });
    }

    await prisma.$transaction(async (tx) => {
      await tx.salaryAttendance.delete({ where: { id } });

      await writeAuditLog(tx, {
        userId: ctx.user.id,
        userName: ctx.user.name,
        userRole: ctx.user.role,
        action: "REVERSE",
        entityType: "SalaryAttendance",
        entityId: id,
        previousValues: {
          employeeName: existing.employee.name,
          date: existing.date.toISOString().slice(0, 10),
          status: existing.status,
          da: existing.da.toString(),
          advance: existing.advance.toString(),
        },
        reason: "Salary attendance entry deleted by Admin",
      });
    });

    return res.json({ success: true });
  } catch (error) {
    return handleApiError(res, error);
  }
}
