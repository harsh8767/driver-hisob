import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { ensureTestEnvLoaded, resetTestDatabase, seedTestUsers } from "../helpers/test-db";

ensureTestEnvLoaded();

import { app } from "@/app";
import { prisma } from "@/config/prisma";

describe("Car Entry, Office Expenses, Salary & 9-Section Company Report (Integration)", () => {
  beforeEach(async () => {
    await resetTestDatabase(prisma);
    await seedTestUsers(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("shouldCalculateCarEntryTripAndFixedTotalsAndForbidBpoDelete", async () => {
    const adminAgent = request.agent(app);
    await adminAgent.post("/api/auth/login").send({ username: "admin", password: "Admin@12345" });

    const vehicleRes = await adminAgent.post("/api/vehicles").send({
      registrationNumber: "3369",
      vehicleType: "Toyota Rumion",
    });
    expect(vehicleRes.status).toBe(201);
    const vehicleId = vehicleRes.body.vehicle.id;

    const bpoAgent = request.agent(app);
    await bpoAgent.post("/api/auth/login").send({ username: "bpo1", password: "Bpo@12345" });

    const tripRes = await bpoAgent.post("/api/car-entries").send({
      entryType: "TRIP",
      date: "2026-12-01",
      vehicleId,
      driverName: "BHARAT MAHAJAN",
      startKm: "171326",
      details: "PUNE TO ICHALKARANJI RETURN",
      creditSale: "6030",
      cashSale: "2000",
      fuel: "2767",
      toll: "530",
      other: "450",
      da: "500",
    });
    expect(tripRes.status).toBe(201);
    expect(Number(tripRes.body.entry.totalSale)).toBe(8030);
    expect(Number(tripRes.body.entry.totalExpense)).toBe(4247);
    expect(Number(tripRes.body.entry.tripBalance)).toBe(3783);

    const fixedRes = await bpoAgent.post("/api/car-entries").send({
      entryType: "FIXED",
      date: "2026-12-02",
      vehicleId,
      details: "Tyre & Battery",
      fixedExpense: "4500",
    });
    expect(fixedRes.status).toBe(201);
    expect(Number(fixedRes.body.entry.tripBalance)).toBe(-4500);

    const listRes = await bpoAgent.get(`/api/car-entries?vehicleId=${vehicleId}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.summary).toMatchObject({
      totalCreditSale: "6030.00",
      totalCashSale: "2000.00",
      totalSale: "8030.00",
      totalTripExpense: "4247.00",
      totalFixedExpense: "4500.00",
      totalExpense: "8747.00",
      netBalance: "-717.00",
      tripCount: 1,
    });

    // BPO cannot delete car entries (403); Admin can
    const bpoDel = await bpoAgent.delete(`/api/car-entries/${fixedRes.body.entry.id}`);
    expect(bpoDel.status).toBe(403);

    const adminDel = await adminAgent.delete(`/api/car-entries/${fixedRes.body.entry.id}`);
    expect(adminDel.status).toBe(200);
  });

  it("shouldAggregateAllThreeFormsIntoCompanyReportAndForbidBpoDelete", async () => {
    const adminAgent = request.agent(app);
    await adminAgent.post("/api/auth/login").send({ username: "admin", password: "Admin@12345" });

    const [driverRes, vehicleRes] = await Promise.all([
      adminAgent.post("/api/drivers").send({
        name: "BHARAT MAHAJAN",
        contactNumber: "9876543210",
        joiningDate: "2026-01-01",
        openingBalance: "0",
      }),
      adminAgent.post("/api/vehicles").send({
        registrationNumber: "3369",
        vehicleType: "Sedan",
      }),
    ]);
    const driverId = driverRes.body.driver.id;
    const vehicleId = vehicleRes.body.vehicle.id;

    const bpoAgent = request.agent(app);
    await bpoAgent.post("/api/auth/login").send({ username: "bpo1", password: "Bpo@12345" });

    // Form 1: Drivers Entry
    const tripRes = await bpoAgent.post("/api/entries").send({
      date: "2026-12-10",
      driverId,
      vehicleId,
      tripDetails: "Airport Drop",
      offAdv: "1000",
      custAdv: "0",
      startKm: "10000",
      fuel: "1500",
      tollParking: "300",
      other: "100",
      da: "400",
      cashJama: "0",
    });
    expect(tripRes.status).toBe(201);

    // Form 2: Car Entry
    const carRes = await bpoAgent.post("/api/car-entries").send({
      entryType: "TRIP",
      date: "2026-12-11",
      vehicleId,
      driverName: "BHARAT MAHAJAN",
      startKm: "10500",
      details: "Corporate Trip",
      creditSale: "5000",
      cashSale: "2000",
      fuel: "1200",
      toll: "200",
      other: "50",
      da: "500",
    });
    expect(carRes.status).toBe(201);

    // Form 3: Office Expense
    const offRes = await bpoAgent.post("/api/office-expenses").send({
      category: "RENT_BILLS",
      date: "2026-12-01",
      title: "Office Rent",
      details: "Monthly office rent",
      paymentMode: "Bank",
      amount: "13000",
    });
    expect(offRes.status).toBe(201);

    const bpoDel = await bpoAgent.delete(`/api/office-expenses/${offRes.body.expense.id}`);
    expect(bpoDel.status).toBe(403);

    const reportRes = await bpoAgent.get(`/api/reports/company-sheet?month=2026-12&vehicleId=${vehicleId}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.monthlySale.grandTotalSale).toBe("7000.00");
    // Fuel = 1500 (Drivers Entry) + 1200 (Car Entry) = 2700
    expect(reportRes.body.fuelDetails.totalFuel).toBe("2700.00");
    // Toll & Other = (300 + 100) + (200 + 50) = 650
    expect(reportRes.body.tollOther.totalTollOther).toBe("650.00");
    expect(reportRes.body.rentBills.total).toBe("13000.00");
  });

  it("shouldCalculateMonthlyAndDailySalaryAndIncludeInCompanyReport", async () => {
    const adminAgent = request.agent(app);
    await adminAgent.post("/api/auth/login").send({ username: "admin", password: "Admin@12345" });

    const bpoAgent = request.agent(app);
    await bpoAgent.post("/api/auth/login").send({ username: "bpo1", password: "Bpo@12345" });

    const emp1Res = await bpoAgent.post("/api/salary/employees").send({
      name: "Rajesh Patil",
      designation: "Driver",
      salaryType: "MONTHLY",
      baseRate: "15000",
    });
    const emp2Res = await bpoAgent.post("/api/salary/employees").send({
      name: "Sachin Shinde",
      designation: "Driver",
      salaryType: "DAILY",
      baseRate: "600",
    });
    const emp1Id = emp1Res.body.employee.id;
    const emp2Id = emp2Res.body.employee.id;

    // Rajesh: 2 Present in Dec 2026 (31 days) -> round(15000/31 * 2) = 968 + DA 450 - Adv 500 = 918
    const e1 = await bpoAgent.post("/api/salary/entries").send({
      employeeId: emp1Id,
      date: "2026-12-01",
      status: "PRESENT",
      da: "250",
      advance: "500",
    });
    await bpoAgent.post("/api/salary/entries").send({
      employeeId: emp1Id,
      date: "2026-12-02",
      status: "PRESENT",
      da: "200",
      advance: "0",
    });

    // Sachin: 1 Present + 1 Half -> 600 * 1.5 = 900 + DA 400 - Adv 300 = 1000
    await bpoAgent.post("/api/salary/entries").send({
      employeeId: emp2Id,
      date: "2026-12-01",
      status: "PRESENT",
      da: "200",
      advance: "300",
    });
    await bpoAgent.post("/api/salary/entries").send({
      employeeId: emp2Id,
      date: "2026-12-02",
      status: "HALF",
      da: "200",
      advance: "0",
    });

    const stmtRes = await bpoAgent.get("/api/salary/statement?month=2026-12");
    expect(stmtRes.status).toBe(200);
    expect(stmtRes.body.summary).toMatchObject({
      employeeCount: 2,
      totalBasic: "1868",
      totalDa: "850.00",
      totalAdvance: "800.00",
      totalNetPay: "1918.00",
    });

    // Included in Section 8 of Company Report
    const reportRes = await bpoAgent.get("/api/reports/company-sheet?month=2026-12");
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.salaries.total).toBe("1918.00");

    // BPO cannot delete salary attendance entries
    const bpoDel = await bpoAgent.delete(`/api/salary/entries/${e1.body.entry.id}`);
    expect(bpoDel.status).toBe(403);
  });
});
