import React from "react";
import { getAdminDashboardStats } from "@/lib/admin-store";
import { AdminOverviewClient } from "@/components/admin/AdminOverviewClient";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const stats = await getAdminDashboardStats();
  return <AdminOverviewClient initialStats={stats} />;
}
