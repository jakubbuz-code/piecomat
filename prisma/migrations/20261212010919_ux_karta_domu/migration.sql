-- CreateTable
CREATE TABLE "OdbiorcaKartyDomu" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "parametry" TEXT NOT NULL,
    "zgodaMarketing" BOOLEAN NOT NULL DEFAULT false,
    "wersjaZgodyMarketing" INTEGER,
    "ip" TEXT,
    "utworzono" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "wyslano" TIMESTAMP(3),
    "zanonimizowano" TIMESTAMP(3),

    CONSTRAINT "OdbiorcaKartyDomu_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OdbiorcaKartyDomu_email_idx" ON "OdbiorcaKartyDomu"("email");

-- CreateIndex
CREATE INDEX "OdbiorcaKartyDomu_ip_utworzono_idx" ON "OdbiorcaKartyDomu"("ip", "utworzono");
