-- AlterTable
ALTER TABLE "orders" ADD COLUMN "midtrans_order_id" TEXT;

-- AlterTable
ALTER TABLE "otp_codes" ADD COLUMN "pending_nama_user" TEXT;
ALTER TABLE "otp_codes" ADD COLUMN "pending_password_hash" TEXT;
