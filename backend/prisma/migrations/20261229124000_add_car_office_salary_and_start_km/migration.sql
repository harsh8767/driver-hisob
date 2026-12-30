-- CreateEnum
CREATE TYPE "CarEntryType" AS ENUM ('TRIP', 'FIXED');

-- CreateEnum
CREATE TYPE "OfficeExpenseCategory" AS ENUM ('MAINTENANCE', 'PAPERS', 'RENT_BILLS', 'OPERATING_PAY', 'SALARY', 'LOAN_EMI', 'OUTSIDE_CAR_SALE', 'OTHER');

-- CreateEnum
CREATE TYPE "SalaryType" AS ENUM ('MONTHLY', 'DAILY');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'HALF', 'ABSENT', 'OFF');

-- AlterTable
ALTER TABLE "TripEntry" DROP COLUMN "daPay",
ADD COLUMN     "startKm" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarEntry" (
    "id" TEXT NOT NULL,
    "entryCode" TEXT NOT NULL,
    "entryType" "CarEntryType" NOT NULL DEFAULT 'TRIP',
    "date" DATE NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "driverName" TEXT,
    "startKm" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "details" TEXT NOT NULL,
    "creditSale" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "cashSale" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalSale" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "fuel" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "toll" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "other" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "da" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "fixedExpense" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalExpense" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tripBalance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CarEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfficeExpense" (
    "id" TEXT NOT NULL,
    "entryCode" TEXT NOT NULL,
    "category" "OfficeExpenseCategory" NOT NULL,
    "date" DATE NOT NULL,
    "vehicleId" TEXT,
    "title" TEXT NOT NULL,
    "details" TEXT,
    "paymentMode" TEXT,
    "amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "extraData" JSONB,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfficeExpense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryEmployee" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "designation" TEXT NOT NULL DEFAULT 'Driver',
    "salaryType" "SalaryType" NOT NULL DEFAULT 'MONTHLY',
    "baseRate" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalaryEmployee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryAttendance" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "status" "AttendanceStatus" NOT NULL DEFAULT 'PRESENT',
    "da" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "advance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalaryAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordResetToken_userId_expiresAt_idx" ON "PasswordResetToken"("userId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "CarEntry_entryCode_key" ON "CarEntry"("entryCode");

-- CreateIndex
CREATE INDEX "CarEntry_vehicleId_date_createdAt_idx" ON "CarEntry"("vehicleId", "date", "createdAt");

-- CreateIndex
CREATE INDEX "CarEntry_entryType_idx" ON "CarEntry"("entryType");

-- CreateIndex
CREATE INDEX "CarEntry_date_idx" ON "CarEntry"("date");

-- CreateIndex
CREATE UNIQUE INDEX "OfficeExpense_entryCode_key" ON "OfficeExpense"("entryCode");

-- CreateIndex
CREATE INDEX "OfficeExpense_category_date_idx" ON "OfficeExpense"("category", "date");

-- CreateIndex
CREATE INDEX "OfficeExpense_vehicleId_idx" ON "OfficeExpense"("vehicleId");

-- CreateIndex
CREATE INDEX "SalaryEmployee_isActive_name_idx" ON "SalaryEmployee"("isActive", "name");

-- CreateIndex
CREATE INDEX "SalaryAttendance_employeeId_date_idx" ON "SalaryAttendance"("employeeId", "date");

-- CreateIndex
CREATE INDEX "SalaryAttendance_date_idx" ON "SalaryAttendance"("date");

-- AddForeignKey
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarEntry" ADD CONSTRAINT "CarEntry_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarEntry" ADD CONSTRAINT "CarEntry_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarEntry" ADD CONSTRAINT "CarEntry_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeExpense" ADD CONSTRAINT "OfficeExpense_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeExpense" ADD CONSTRAINT "OfficeExpense_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficeExpense" ADD CONSTRAINT "OfficeExpense_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryAttendance" ADD CONSTRAINT "SalaryAttendance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "SalaryEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryAttendance" ADD CONSTRAINT "SalaryAttendance_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

