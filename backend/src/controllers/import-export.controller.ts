import type { Request, Response } from "express";
import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { prisma } from "../config/prisma";
import { handleApiError, requireAuth } from "../middleware/auth";
import { parseMasterEntriesWorkbook } from "../services/excel-import.service";
import { generateNextEntryCode } from "../services/code-gen.service";
import { formatINR, recalculateDriverLedger } from "../services/ledger.service";
import { writeAuditLog } from "../services/audit.service";
import { getDriverSummaryData } from "../services/summary.service";
import { getCompanyReportData, getReportsData } from "../services/report-data.service";

function styleHeaderRow(row: ExcelJS.Row, fillHex = "FF234675") {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fillHex } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = {
      top: { style: "thin", color: { argb: "FFD0D7E5" } },
      bottom: { style: "thin", color: { argb: "FFD0D7E5" } },
    };
  });
  row.height = 24;
}

function sanitizeExcelCell(val: string | null | undefined): string {
  if (!val) return "";
  return /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
}

export async function importExcel(req: Request, res: Response) {
  try {
    const ctx = await requireAuth(req, ["ADMIN"]);
    const file = req.file;
    const mode = (req.body?.mode as string) || "preview";

    if (!file) {
      return res.status(400).json({ error: "Excel file is required" });
    }
    if (!file.originalname.toLowerCase().endsWith(".xlsx")) {
      return res.status(400).json({ error: "Only .xlsx files are allowed" });
    }
    if (
      file.buffer.length < 4 ||
      file.buffer[0] !== 0x50 ||
      file.buffer[1] !== 0x4b ||
      file.buffer[2] !== 0x03 ||
      file.buffer[3] !== 0x04
    ) {
      return res.status(400).json({ error: "Invalid .xlsx file format" });
    }

    const [drivers, vehicles, existingEntries] = await Promise.all([
      prisma.driver.findMany({ select: { id: true, name: true } }),
      prisma.vehicle.findMany({ select: { id: true, registrationNumber: true } }),
      prisma.tripEntry.findMany({
        select: {
          date: true,
          driverId: true,
          vehicleId: true,
          tripDetails: true,
          offAdv: true,
          custAdv: true,
          fuel: true,
          da: true,
          cashJama: true,
        },
      }),
    ]);

    const existingKeys = new Set(
      existingEntries.map((e) =>
        [
          e.date.toISOString().slice(0, 10),
          e.driverId,
          e.vehicleId,
          e.tripDetails.trim().toUpperCase(),
          Number(e.offAdv).toFixed(2),
          Number(e.custAdv).toFixed(2),
          Number(e.fuel).toFixed(2),
          Number(e.da).toFixed(2),
          Number(e.cashJama).toFixed(2),
        ].join("|")
      )
    );

    const parsed = await parseMasterEntriesWorkbook(file.buffer, drivers, vehicles, existingKeys);

    if (mode !== "confirm") {
      return res.json(parsed);
    }

    const validRows = parsed.rows.filter(
      (r) => r.errors.length === 0 && !r.isDuplicate && r.driverId && r.vehicleId
    );

    if (validRows.length === 0) {
      return res.status(400).json({ error: "No valid non-duplicate rows to import" });
    }

    const importedCount = await prisma.$transaction(async (tx) => {
      const affectedDriverIds = new Set<string>();

      for (const row of validRows) {
        const entryCode = await generateNextEntryCode(tx);
        await tx.tripEntry.create({
          data: {
            entryCode,
            date: new Date(`${row.date}T00:00:00.000Z`),
            driverId: row.driverId!,
            vehicleId: row.vehicleId!,
            tripDetails: row.tripDetails,
            offAdv: row.offAdv,
            custAdv: row.custAdv,
            startKm: row.startKm,
            fuel: row.fuel,
            tollParking: row.tollParking,
            other: row.other,
            da: row.da,
            cashJama: row.cashJama,
            tripBalance: row.tripBalance,
            runningBalance: "0.00",
            remark: row.remark || null,
            createdById: ctx.user.id,
            updatedById: ctx.user.id,
          },
        });
        affectedDriverIds.add(row.driverId!);
      }

      for (const driverId of affectedDriverIds) {
        await recalculateDriverLedger(tx, driverId);
      }

      await writeAuditLog(tx, {
        userId: ctx.user.id,
        userName: ctx.user.name,
        userRole: ctx.user.role,
        action: "IMPORT",
        entityType: "TripEntry",
        entityId: file.originalname,
        updatedValues: {
          fileName: file.originalname,
          importedCount: validRows.length,
          skippedInvalid: parsed.invalidCount,
          skippedDuplicate: parsed.duplicateCount,
        },
        reason: `Excel import from ${file.originalname}`,
      });

      return validRows.length;
    });

    return res.json({
      importedCount,
      skippedInvalid: parsed.invalidCount,
      skippedDuplicate: parsed.duplicateCount,
    });
  } catch (error) {
    return handleApiError(res, error);
  }
}

function addExcelSection(
  sheet: ExcelJS.Worksheet,
  title: string,
  headers: string[],
  rows: Array<Array<string | number>>,
  moneyCols: number[] = [],
  totalRow?: Array<string | number>
) {
  const titleRow = sheet.addRow([title]);
  titleRow.font = { bold: true, size: 11, color: { argb: "FF2B1E3F" } };
  const headerRow = sheet.addRow(headers);
  styleHeaderRow(headerRow);

  for (const r of rows) {
    const row = sheet.addRow(r);
    for (const c of moneyCols) {
      row.getCell(c).numFmt = "#,##0.00";
    }
  }

  if (totalRow) {
    const tRow = sheet.addRow(totalRow);
    tRow.font = { bold: true };
    for (const c of moneyCols) {
      tRow.getCell(c).numFmt = "#,##0.00";
    }
  }
  sheet.addRow([]);
}

export async function exportExcel(req: Request, res: Response) {
  try {
    const ctx = await requireAuth(req, ["ADMIN", "BPO"]);
    const type = (req.query.type as string) || "master";
    const driverId = req.query.driverId as string | undefined;
    const vehicleId = req.query.vehicleId as string | undefined;
    const fromDate = req.query.fromDate as string | undefined;
    const toDate = req.query.toDate as string | undefined;
    const month = req.query.month as string | undefined;
    const fuelRate = req.query.fuelRate ? Number(req.query.fuelRate) : undefined;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Driver Hisob System";
    workbook.created = new Date();

    let filename = `driver-hisob-${type}.xlsx`;

    if (type === "company") {
      const data = await getCompanyReportData({ month, fuelRate });
      filename = `company-monthly-sheet-${data.month}.xlsx`;
      const sheet = workbook.addWorksheet("Company_Monthly_Sheet");

      addExcelSection(
        sheet,
        `PROFIT & LOSS SUMMARY (${data.month})`,
        ["METRIC", "AMOUNT (₹)"],
        [
          ["All Sale", Number(data.grandTotals.allSale)],
          ["All Expenses", Number(data.grandTotals.allExpenses)],
          ["Net Profit / Loss", Number(data.grandTotals.netProfit)],
        ],
        [2]
      );

      addExcelSection(
        sheet,
        "1. MONTHLY SALE",
        ["NO", "CAR NAME", "NUMBER", "CASH", "CREDIT", "TOTAL"],
        [
          ...data.monthlySale.rows.map((r) => [
            r.no,
            sanitizeExcelCell(r.carName),
            sanitizeExcelCell(r.number),
            Number(r.cash),
            Number(r.credit),
            Number(r.total),
          ]),
          ...data.monthlySale.outsideCarSales.map((o) => [
            "—",
            sanitizeExcelCell(o.title),
            sanitizeExcelCell(o.details),
            0,
            0,
            o.amount,
          ]),
        ],
        [4, 5, 6],
        ["", "TOTAL", "", "", "", Number(data.monthlySale.grandTotalSale)]
      );

      addExcelSection(
        sheet,
        "2. ALL FUEL DETAILS",
        ["NO", "CAR NAME", "RS/L", "FUEL AMT", "QUANTITY (L)", "TOTAL KM", "AVG KM/L", "RS/KM"],
        data.fuelDetails.rows.map((r) => [
          r.no,
          sanitizeExcelCell(r.carName),
          Number(r.rsPerLiter),
          Number(r.cash),
          Number(r.quantity),
          Number(r.totalKm),
          Number(r.avgPerLiter),
          Number(r.rsPerKm),
        ]),
        [3, 4, 5, 7, 8],
        ["", "TOTAL", "", Number(data.fuelDetails.totalFuel), "", "", "", ""]
      );

      addExcelSection(
        sheet,
        "3. ALL TOLL PARKING & OTHER",
        ["NO", "CAR NAME", "TOLL & PARKING", "OTHER", "TOTAL"],
        data.tollOther.rows.map((r) => [
          r.no,
          sanitizeExcelCell(r.carName),
          Number(r.tollParking),
          Number(r.other),
          Number(r.total),
        ]),
        [3, 4, 5],
        ["", "TOTAL", "", "", Number(data.tollOther.totalTollOther)]
      );

      const officeSections = [
        { title: "4. ALL CARS MAINTENANCE", sec: data.maintenance },
        { title: "5. ALL CARS PAPERS", sec: data.papers },
        { title: "6. RENT & BILLS", sec: data.rentBills },
        { title: "7. MONTHLY TOTAL OPERATING PAY", sec: data.operatingPay },
        { title: "8. ALL EMPLOYEE SALARY", sec: data.salaries },
        { title: "9. ALL LOAN / EMI", sec: data.loans },
      ];
      for (const item of officeSections) {
        addExcelSection(
          sheet,
          item.title,
          ["NO", "TITLE / CAR", "DETAILS", "TOTAL (₹)"],
          item.sec.rows.map((r) => [
            r.no,
            sanitizeExcelCell(r.carName || r.title),
            sanitizeExcelCell(r.details || r.title || "—"),
            Number(r.amount),
          ]),
          [4],
          ["", "TOTAL", "", Number(item.sec.total)]
        );
      }

      sheet.columns.forEach((col) => (col.width = 18));
      sheet.getColumn(2).width = 28;
      sheet.getColumn(3).width = 32;
    } else if (type === "car_sheet") {
      const data = await getCompanyReportData({ month, vehicleId, fuelRate });
      const car = data.particularCarSheet;
      if (!car) {
        return res.status(400).json({ error: "Select a vehicle for Particular Car Sheet export." });
      }
      const reg = car.vehicle?.registrationNumber || "car";
      filename = `car-sheet-${reg.replace(/\s+/g, "_")}-${data.month}.xlsx`;
      const sheet = workbook.addWorksheet("Particular_Car_Sheet");

      addExcelSection(
        sheet,
        `PARTICULAR CAR SHEET — ${car.vehicle ? `${car.vehicle.vehicleType} (${car.vehicle.registrationNumber})` : ""} [${data.month}]`,
        ["DATE", "START KM", "DRIVER", "TRAVELS DETAILS", "CREDIT", "CASH", "FUEL", "TOLL/P", "OTHER", "DA", "TOTAL"],
        car.trips.map((t) => [
          t.date,
          Number(t.startKm),
          sanitizeExcelCell(t.driverName),
          sanitizeExcelCell(t.details),
          Number(t.creditSale),
          Number(t.cashSale),
          Number(t.fuel),
          Number(t.toll),
          Number(t.other),
          Number(t.da),
          Number(t.tripBalance),
        ]),
        [5, 6, 7, 8, 9, 10, 11],
        [
          "TOTAL SALE",
          "",
          "",
          Number(car.totals.totalSale),
          Number(car.totals.creditSale),
          Number(car.totals.cashSale),
          Number(car.totals.fuel),
          Number(car.totals.toll),
          Number(car.totals.other),
          Number(car.totals.da),
          Number(car.totals.tripProfit),
        ]
      );

      addExcelSection(
        sheet,
        "FIXED / OTHER DETAILS",
        ["EXPENSE", "DATE", "AMOUNT (₹)"],
        car.fixedExpenses.map((f) => [
          sanitizeExcelCell(f.label),
          f.date,
          Number(f.amount),
        ]),
        [3],
        ["FIXED TOTAL", "", Number(car.totals.fixedTotal)]
      );

      const netRow = sheet.addRow(["NET PROFIT", "", Number(car.totals.netProfit)]);
      netRow.font = { bold: true };
      netRow.getCell(3).numFmt = "#,##0.00";

      sheet.columns.forEach((col) => (col.width = 14));
      sheet.getColumn(1).width = 24;
      sheet.getColumn(4).width = 32;
    } else if (type === "vehicle") {
      const data = await getReportsData({ userRole: ctx.user.role, fromDate, toDate });
      const sheet = workbook.addWorksheet("Vehicle_Wise_Expenses");
      addExcelSection(
        sheet,
        "VEHICLE-WISE EXPENSES",
        ["VEHICLE", "TYPE", "TRIPS", "OFF ADV", "CUST ADV", "FUEL", "TOLL/P", "OTHER", "CASH JAMA", "NET TRIP BAL"],
        data.vehicleWise.map((v) => [
          sanitizeExcelCell(v.registrationNumber),
          sanitizeExcelCell(v.vehicleType),
          v.tripCount,
          Number(v.offAdv),
          Number(v.custAdv),
          Number(v.fuel),
          Number(v.tollParking),
          Number(v.other),
          Number(v.cashJama),
          Number(v.tripBalance),
        ]),
        [4, 5, 6, 7, 8, 9, 10]
      );
      sheet.columns.forEach((col) => (col.width = 16));
      sheet.getColumn(1).width = 20;
    } else if (type === "date") {
      const data = await getReportsData({ userRole: ctx.user.role, fromDate, toDate });
      const sheet = workbook.addWorksheet("Date_Wise_Summary");
      addExcelSection(
        sheet,
        "DATE-WISE TRIP SUMMARY",
        ["DATE", "TRIPS", "OFF ADV", "CUST ADV", "FUEL", "TOLL/P", "DA", "CASH JAMA", "NET TRIP BAL"],
        data.dateWise.map((d) => [
          d.date,
          d.tripCount,
          Number(d.offAdv),
          Number(d.custAdv),
          Number(d.fuel),
          Number(d.tollParking),
          Number(d.da),
          Number(d.cashJama),
          Number(d.tripBalance),
        ]),
        [3, 4, 5, 6, 7, 8, 9]
      );
      sheet.columns.forEach((col) => (col.width = 16));
    } else if (type === "bpo") {
      const data = await getReportsData({ userRole: ctx.user.role, fromDate, toDate });
      const sheet = workbook.addWorksheet("BPO_Activity");
      addExcelSection(
        sheet,
        "BPO EMPLOYEE ACTIVITY",
        ["EMPLOYEE NAME", "USERNAME", "ROLE", "ENTRIES CREATED", "ENTRIES LAST UPDATED", "TOTAL AUDIT EVENTS"],
        data.bpoActivity.map((u) => [
          sanitizeExcelCell(u.name),
          `@${u.username}`,
          u.role,
          u._count.createdEntries,
          u._count.updatedEntries,
          u._count.auditLogs,
        ])
      );
      sheet.columns.forEach((col) => (col.width = 20));
    } else if (type === "summary") {
      const data = await getDriverSummaryData({ fromDate, toDate });
      const sheet = workbook.addWorksheet("Driver_Summary");
      const header = sheet.addRow([
        "DRIVER NAME",
        "OPENING BAL",
        "OFF ADV",
        "CUST ADV",
        "FUEL",
        "TOLL/P",
        "OTHER",
        "DA",
        "CASH JAMA",
        "NET BALANCE",
      ]);
      styleHeaderRow(header);

      for (const r of data.rows) {
        const row = sheet.addRow([
          sanitizeExcelCell(r.driverName),
          Number(r.openingBal),
          Number(r.offAdv),
          Number(r.custAdv),
          Number(r.fuel),
          Number(r.tollParking),
          Number(r.other),
          Number(r.da),
          Number(r.cashJama),
          Number(r.netBalance),
        ]);
        for (let c = 2; c <= 10; c++) row.getCell(c).numFmt = "#,##0.00";
      }

      const totalRow = sheet.addRow([
        "TOTAL",
        Number(data.totals.openingBal),
        Number(data.totals.offAdv),
        Number(data.totals.custAdv),
        Number(data.totals.fuel),
        Number(data.totals.tollParking),
        Number(data.totals.other),
        Number(data.totals.da),
        Number(data.totals.cashJama),
        Number(data.totals.netBalance),
      ]);
      totalRow.font = { bold: true };
      for (let c = 2; c <= 10; c++) totalRow.getCell(c).numFmt = "#,##0.00";
      sheet.columns.forEach((col) => (col.width = 16));
      sheet.getColumn(1).width = 24;
    } else if (type === "ledger" && driverId) {
      const driver = await prisma.driver.findUnique({ where: { id: driverId } });
      if (!driver) {
        return res.status(404).json({ error: "Driver not found" });
      }
      filename = `ledger-${driver.name.replace(/\s+/g, "_")}.xlsx`;

      const where: Record<string, unknown> = { driverId };
      if (fromDate || toDate) {
        where.date = {
          ...(fromDate ? { gte: new Date(fromDate) } : {}),
          ...(toDate ? { lte: new Date(toDate) } : {}),
        };
      }
      const entries = await prisma.tripEntry.findMany({
        where,
        include: { vehicle: { select: { registrationNumber: true } } },
        orderBy: [{ date: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      });

      const sheet = workbook.addWorksheet("Single_Driver_Ledger");
      sheet.addRow(["DRIVER:", sanitizeExcelCell(driver.name), "DRIVER ID:", driver.driverCode]);
      sheet.addRow(["OPENING BALANCE:", Number(driver.openingBalance)]);
      sheet.addRow([]);

      const header = sheet.addRow([
        "DATE",
        "CAR",
        "TRIP DETAILS",
        "OFF ADV",
        "CUST ADV",
        "START KM",
        "FUEL",
        "TOLL/P",
        "OTHER",
        "DA",
        "CASH JAMA",
        "TRIP BALANCE",
        "RUNNING BALANCE",
        "REMARK",
      ]);
      styleHeaderRow(header, "FF4B5C92");

      sheet.addRow([
        "",
        "",
        "OPENING BALANCE",
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        Number(driver.openingBalance),
        "",
      ]);

      for (const e of entries) {
        const row = sheet.addRow([
          e.date.toISOString().slice(0, 10),
          sanitizeExcelCell(e.vehicle.registrationNumber),
          sanitizeExcelCell(e.tripDetails),
          Number(e.offAdv),
          Number(e.custAdv),
          Number(e.startKm),
          Number(e.fuel),
          Number(e.tollParking),
          Number(e.other),
          Number(e.da),
          Number(e.cashJama),
          Number(e.tripBalance),
          Number(e.runningBalance),
          sanitizeExcelCell(e.remark),
        ]);
        for (let c = 4; c <= 13; c++) row.getCell(c).numFmt = "#,##0.00";
      }
      sheet.columns.forEach((col) => (col.width = 14));
      sheet.getColumn(3).width = 34;
    } else {
      const where: Record<string, unknown> = {};
      if (driverId) where.driverId = driverId;
      if (vehicleId) where.vehicleId = vehicleId;
      if (fromDate || toDate) {
        where.date = {
          ...(fromDate ? { gte: new Date(fromDate) } : {}),
          ...(toDate ? { lte: new Date(toDate) } : {}),
        };
      }

      const entries = await prisma.tripEntry.findMany({
        where,
        include: {
          driver: { select: { name: true } },
          vehicle: { select: { registrationNumber: true } },
          createdBy: { select: { name: true } },
        },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      });

      const sheet = workbook.addWorksheet("Master_Entries");
      const header = sheet.addRow([
        "ENTRY ID",
        "DATE",
        "DRIVER",
        "CAR",
        "TRIP DETAILS",
        "OFF ADV",
        "CUST ADV",
        "START KM",
        "FUEL",
        "TOLL/P",
        "OTHER",
        "DA",
        "CASH JAMA",
        "BALANCE",
        "REMARK",
        "CREATED BY",
      ]);
      styleHeaderRow(header);

      for (const e of entries) {
        const row = sheet.addRow([
          e.entryCode,
          e.date.toISOString().slice(0, 10),
          sanitizeExcelCell(e.driver.name),
          sanitizeExcelCell(e.vehicle.registrationNumber),
          sanitizeExcelCell(e.tripDetails),
          Number(e.offAdv),
          Number(e.custAdv),
          Number(e.startKm),
          Number(e.fuel),
          Number(e.tollParking),
          Number(e.other),
          Number(e.da),
          Number(e.cashJama),
          Number(e.tripBalance),
          sanitizeExcelCell(e.remark),
          sanitizeExcelCell(e.createdBy.name),
        ]);
        for (let c = 6; c <= 14; c++) row.getCell(c).numFmt = "#,##0.00";
      }
      sheet.columns.forEach((col) => (col.width = 14));
      sheet.getColumn(3).width = 22;
      sheet.getColumn(5).width = 34;
    }

    const buffer = await workbook.xlsx.writeBuffer();
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send(Buffer.from(buffer));
  } catch (error) {
    return handleApiError(res, error);
  }
}

function addPdfSection(
  doc: jsPDF,
  title: string,
  head: string[],
  body: Array<Array<string | number>>,
  foot?: string[]
) {
  const prevY = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  let startY = prevY ? prevY + 24 : 66;
  const pageHeight = doc.internal.pageSize.getHeight();
  if (startY > pageHeight - 70) {
    doc.addPage();
    startY = 40;
  }
  doc.setFontSize(10);
  doc.text(title, 40, startY - 6);
  autoTable(doc, {
    startY,
    styles: { fontSize: 7.5, cellPadding: 3 },
    headStyles: { fillColor: [43, 30, 63] },
    footStyles: { fillColor: [230, 226, 236], textColor: [31, 26, 41], fontStyle: "bold" },
    head: [head],
    body: body.length > 0 ? body : [["No entries", ...Array(Math.max(0, head.length - 1)).fill("")]],
    ...(foot ? { foot: [foot] } : {}),
  });
}

export async function exportPdf(req: Request, res: Response) {
  try {
    const ctx = await requireAuth(req, ["ADMIN", "BPO"]);
    const type = (req.query.type as string) || "summary";
    const driverId = req.query.driverId as string | undefined;
    const vehicleId = req.query.vehicleId as string | undefined;
    const fromDate = req.query.fromDate as string | undefined;
    const toDate = req.query.toDate as string | undefined;
    const month = req.query.month as string | undefined;
    const fuelRate = req.query.fuelRate ? Number(req.query.fuelRate) : undefined;

    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    const dateRangeLabel =
      fromDate || toDate ? `Period: ${fromDate || "Start"} to ${toDate || "Present"}` : "All Dates";
    let filename = `driver-hisob-${type}.pdf`;

    if (type === "company") {
      const data = await getCompanyReportData({ month, fuelRate });
      filename = `company-monthly-sheet-${data.month}.pdf`;
      doc.setFontSize(14);
      doc.text("Shree Travels — Company Monthly Sheet", 40, 36);
      doc.setFontSize(9);
      doc.text(
        `Month: ${data.month} | All Sale: Rs. ${formatINR(data.grandTotals.allSale)} | All Expenses: Rs. ${formatINR(data.grandTotals.allExpenses)} | Net Profit: Rs. ${formatINR(data.grandTotals.netProfit)}`,
        40,
        52
      );

      addPdfSection(
        doc,
        "1. MONTHLY SALE",
        ["NO", "CAR NAME", "NUMBER", "CASH", "CREDIT", "TOTAL"],
        [
          ...data.monthlySale.rows.map((r) => [
            r.no,
            r.carName,
            r.number,
            formatINR(r.cash),
            formatINR(r.credit),
            formatINR(r.total),
          ]),
          ...data.monthlySale.outsideCarSales.map((o) => [
            "—",
            o.title,
            o.details,
            "—",
            "—",
            formatINR(String(o.amount)),
          ]),
        ],
        ["", "TOTAL", "", "", "", formatINR(data.monthlySale.grandTotalSale)]
      );

      addPdfSection(
        doc,
        "2. ALL FUEL DETAILS",
        ["NO", "CAR NAME", "RS/L", "FUEL AMT", "QTY (L)", "TOTAL KM", "AVG KM/L", "RS/KM"],
        data.fuelDetails.rows.map((r) => [
          r.no,
          r.carName,
          r.rsPerLiter,
          formatINR(r.cash),
          r.quantity,
          r.totalKm,
          r.avgPerLiter,
          r.rsPerKm,
        ]),
        ["", "TOTAL", "", formatINR(data.fuelDetails.totalFuel), "", "", "", ""]
      );

      addPdfSection(
        doc,
        "3. ALL TOLL PARKING & OTHER",
        ["NO", "CAR NAME", "TOLL & PARKING", "OTHER", "TOTAL"],
        data.tollOther.rows.map((r) => [
          r.no,
          r.carName,
          formatINR(r.tollParking),
          formatINR(r.other),
          formatINR(r.total),
        ]),
        ["", "TOTAL", "", "", formatINR(data.tollOther.totalTollOther)]
      );

      const officeSections = [
        { title: "4. ALL CARS MAINTENANCE", sec: data.maintenance },
        { title: "5. ALL CARS PAPERS", sec: data.papers },
        { title: "6. RENT & BILLS", sec: data.rentBills },
        { title: "7. MONTHLY TOTAL OPERATING PAY", sec: data.operatingPay },
        { title: "8. ALL EMPLOYEE SALARY", sec: data.salaries },
        { title: "9. ALL LOAN / EMI", sec: data.loans },
      ];
      for (const item of officeSections) {
        addPdfSection(
          doc,
          item.title,
          ["NO", "TITLE / CAR", "DETAILS", "TOTAL (Rs.)"],
          item.sec.rows.map((r) => [
            r.no,
            r.carName || r.title,
            r.details || r.title || "—",
            formatINR(r.amount),
          ]),
          ["", "TOTAL", "", formatINR(item.sec.total)]
        );
      }
    } else if (type === "car_sheet") {
      const data = await getCompanyReportData({ month, vehicleId, fuelRate });
      const car = data.particularCarSheet;
      if (!car) {
        return res.status(400).json({ error: "Select a vehicle for Particular Car Sheet export." });
      }
      const reg = car.vehicle?.registrationNumber || "car";
      filename = `car-sheet-${reg.replace(/\s+/g, "_")}-${data.month}.pdf`;
      doc.setFontSize(14);
      doc.text(
        `Particular Car Sheet — ${car.vehicle ? `${car.vehicle.vehicleType} (${car.vehicle.registrationNumber})` : ""}`,
        40,
        36
      );
      doc.setFontSize(9);
      doc.text(
        `Month: ${data.month} | Total Sale: Rs. ${formatINR(car.totals.totalSale)} | Fixed Total: Rs. ${formatINR(car.totals.fixedTotal)} | Net Profit: Rs. ${formatINR(car.totals.netProfit)}`,
        40,
        52
      );

      addPdfSection(
        doc,
        "TRIP ENTRIES",
        ["DATE", "START KM", "DRIVER", "TRAVELS DETAILS", "CREDIT", "CASH", "FUEL", "TOLL/P", "OTHER", "DA", "TOTAL"],
        car.trips.map((t) => [
          t.date,
          t.startKm,
          t.driverName,
          t.details,
          formatINR(t.creditSale),
          formatINR(t.cashSale),
          formatINR(t.fuel),
          formatINR(t.toll),
          formatINR(t.other),
          formatINR(t.da),
          formatINR(t.tripBalance),
        ]),
        [
          "TOTAL",
          "",
          "",
          `Sale: ${formatINR(car.totals.totalSale)}`,
          formatINR(car.totals.creditSale),
          formatINR(car.totals.cashSale),
          formatINR(car.totals.fuel),
          formatINR(car.totals.toll),
          formatINR(car.totals.other),
          formatINR(car.totals.da),
          formatINR(car.totals.tripProfit),
        ]
      );

      addPdfSection(
        doc,
        "FIXED / OTHER DETAILS",
        ["EXPENSE", "DATE", "AMOUNT (Rs.)"],
        car.fixedExpenses.map((f) => [f.label, f.date, formatINR(f.amount)]),
        ["FIXED TOTAL", "", formatINR(car.totals.fixedTotal)]
      );
    } else if (type === "vehicle") {
      const data = await getReportsData({ userRole: ctx.user.role, fromDate, toDate });
      doc.setFontSize(14);
      doc.text("Driver Hisob — Vehicle-wise Expenses", 40, 38);
      doc.setFontSize(9);
      doc.text(`${dateRangeLabel} | Generated: ${new Date().toISOString().slice(0, 10)}`, 40, 54);
      addPdfSection(
        doc,
        "VEHICLE-WISE EXPENSES",
        ["VEHICLE", "TYPE", "TRIPS", "OFF ADV", "CUST ADV", "FUEL", "TOLL/P", "OTHER", "CASH JAMA", "NET TRIP BAL"],
        data.vehicleWise.map((v) => [
          v.registrationNumber,
          v.vehicleType,
          v.tripCount,
          formatINR(v.offAdv),
          formatINR(v.custAdv),
          formatINR(v.fuel),
          formatINR(v.tollParking),
          formatINR(v.other),
          formatINR(v.cashJama),
          formatINR(v.tripBalance),
        ])
      );
    } else if (type === "date") {
      const data = await getReportsData({ userRole: ctx.user.role, fromDate, toDate });
      doc.setFontSize(14);
      doc.text("Driver Hisob — Date-wise Trip Summary", 40, 38);
      doc.setFontSize(9);
      doc.text(`${dateRangeLabel} | Generated: ${new Date().toISOString().slice(0, 10)}`, 40, 54);
      addPdfSection(
        doc,
        "DATE-WISE TRIP SUMMARY",
        ["DATE", "TRIPS", "OFF ADV", "CUST ADV", "FUEL", "TOLL/P", "DA", "CASH JAMA", "NET TRIP BAL"],
        data.dateWise.map((d) => [
          d.date,
          d.tripCount,
          formatINR(d.offAdv),
          formatINR(d.custAdv),
          formatINR(d.fuel),
          formatINR(d.tollParking),
          formatINR(d.da),
          formatINR(d.cashJama),
          formatINR(d.tripBalance),
        ])
      );
    } else if (type === "bpo") {
      const data = await getReportsData({ userRole: ctx.user.role, fromDate, toDate });
      doc.setFontSize(14);
      doc.text("Driver Hisob — BPO Employee Activity", 40, 38);
      doc.setFontSize(9);
      doc.text(`${dateRangeLabel} | Generated: ${new Date().toISOString().slice(0, 10)}`, 40, 54);
      addPdfSection(
        doc,
        "BPO EMPLOYEE ACTIVITY",
        ["EMPLOYEE NAME", "USERNAME", "ROLE", "ENTRIES CREATED", "ENTRIES UPDATED", "AUDIT EVENTS"],
        data.bpoActivity.map((u) => [
          u.name,
          `@${u.username}`,
          u.role,
          u._count.createdEntries,
          u._count.updatedEntries,
          u._count.auditLogs,
        ])
      );
    } else if (type === "ledger" && driverId) {
      const driver = await prisma.driver.findUnique({ where: { id: driverId } });
      if (!driver) {
        return res.status(404).json({ error: "Driver not found" });
      }
      const where: Record<string, unknown> = { driverId };
      if (fromDate || toDate) {
        where.date = {
          ...(fromDate ? { gte: new Date(fromDate) } : {}),
          ...(toDate ? { lte: new Date(toDate) } : {}),
        };
      }
      const entries = await prisma.tripEntry.findMany({
        where,
        include: { vehicle: { select: { registrationNumber: true } } },
        orderBy: [{ date: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      });

      doc.setFontSize(14);
      doc.text(`Driver Ledger — ${driver.name} (${driver.driverCode})`, 40, 38);
      doc.setFontSize(9);
      doc.text(
        `Opening Balance: Rs. ${formatINR(driver.openingBalance.toString())} | ${dateRangeLabel}`,
        40,
        54
      );

      autoTable(doc, {
        startY: 66,
        styles: { fontSize: 7.5, cellPadding: 3 },
        headStyles: { fillColor: [35, 70, 117] },
        head: [[
          "DATE",
          "CAR",
          "TRIP DETAILS",
          "OFF ADV",
          "CUST ADV",
          "START KM",
          "FUEL",
          "TOLL/P",
          "OTHER",
          "DA",
          "CASH JAMA",
          "TRIP BAL",
          "RUNNING BAL",
        ]],
        body: entries.map((e) => [
          e.date.toISOString().slice(0, 10),
          e.vehicle.registrationNumber,
          e.tripDetails,
          formatINR(e.offAdv.toString()),
          formatINR(e.custAdv.toString()),
          formatINR(e.startKm.toString()),
          formatINR(e.fuel.toString()),
          formatINR(e.tollParking.toString()),
          formatINR(e.other.toString()),
          formatINR(e.da.toString()),
          formatINR(e.cashJama.toString()),
          formatINR(e.tripBalance.toString()),
          formatINR(e.runningBalance.toString()),
        ]),
      });
    } else {
      const data = await getDriverSummaryData({ fromDate, toDate });
      doc.setFontSize(14);
      doc.text("Driver Hisob — Driver Summary Report", 40, 38);
      doc.setFontSize(9);
      doc.text(`${dateRangeLabel} | Generated: ${new Date().toISOString().slice(0, 10)}`, 40, 54);

      autoTable(doc, {
        startY: 66,
        styles: { fontSize: 8, cellPadding: 4 },
        headStyles: { fillColor: [35, 70, 117] },
        footStyles: { fillColor: [216, 226, 248], textColor: [0, 0, 0], fontStyle: "bold" },
        head: [[
          "DRIVER NAME",
          "OPENING BAL",
          "OFF ADV",
          "CUST ADV",
          "FUEL",
          "TOLL/P",
          "OTHER",
          "DA",
          "CASH JAMA",
          "NET BALANCE",
        ]],
        body: data.rows.map((r) => [
          r.driverName,
          formatINR(r.openingBal),
          formatINR(r.offAdv),
          formatINR(r.custAdv),
          formatINR(r.fuel),
          formatINR(r.tollParking),
          formatINR(r.other),
          formatINR(r.da),
          formatINR(r.cashJama),
          formatINR(r.netBalance),
        ]),
        foot: [[
          "TOTAL",
          formatINR(data.totals.openingBal),
          formatINR(data.totals.offAdv),
          formatINR(data.totals.custAdv),
          formatINR(data.totals.fuel),
          formatINR(data.totals.tollParking),
          formatINR(data.totals.other),
          formatINR(data.totals.da),
          formatINR(data.totals.cashJama),
          formatINR(data.totals.netBalance),
        ]],
      });
    }

    const pdfArrayBuffer = doc.output("arraybuffer");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send(Buffer.from(pdfArrayBuffer));
  } catch (error) {
    return handleApiError(res, error);
  }
}
