import React from "react";
import { getAdminSession } from "@/lib/admin-auth";
import { isMysqlConfigured } from "@/lib/db";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import { AdminShell } from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminSectionLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getAdminSession();
  if (!session) {
    return <AdminLoginForm />;
  }

  return (
    <AdminShell
      username={session.username}
      storageMode={isMysqlConfigured() ? "mysql" : "json"}
    >
      {children}
    </AdminShell>
  );
}
