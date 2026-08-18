/*
  Warnings:

  - Added the required column `request_hash` to the `cash_in_operations` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "cash_in_operations" ADD COLUMN     "request_hash" TEXT NOT NULL;
