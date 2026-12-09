"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AdminPagination } from "@/components/admin/AdminPagination";

export default function AdminLeadsPage() {
  const [activeTab, setActiveTab] = useState<"inquiries" | "chatbot">("inquiries");
  const [inquiries, setInquiries] = useState<Array<Record<string, unknown>>>([]);
  const [inquiriesTotal, setInquiriesTotal] = useState(0);
  const [inquiriesTotalPages, setInquiriesTotalPages] = useState(1);

  const [chatbot, setChatbot] = useState<Array<Record<string, unknown>>>([]);
  const [chatbotTotal, setChatbotTotal] = useState(0);
  const [chatbotTotalPages, setChatbotTotalPages] = useState(1);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [storage, setStorage] = useState<"mysql" | "json">("mysql");
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(pageSize),
        type: typeFilter,
        search,
      });
      const res = await fetch(`/api/admin/inquiries?${qs.toString()}`);
      const data = (await res.json()) as {
        inquiries?: Array<Record<string, unknown>>;
        inquiriesTotal?: number;
        inquiriesTotalPages?: number;
        chatbotSubmissions?: Array<Record<string, unknown>>;
        chatbotTotal?: number;
        chatbotTotalPages?: number;
        storage?: "mysql" | "json";
      };
      setInquiries(data.inquiries || []);
      setInquiriesTotal(data.inquiriesTotal || 0);
      setInquiriesTotalPages(data.inquiriesTotalPages || 1);
      setChatbot(data.chatbotSubmissions || []);
      setChatbotTotal(data.chatbotTotal || 0);
      setChatbotTotalPages(data.chatbotTotalPages || 1);
      if (data.storage) setStorage(data.storage);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, typeFilter, search]);

  useEffect(() => {
    load();
  }, [load]);

  function exportCsv() {
    const headers = ["ID", "Type", "Name", "Phone", "Email", "Details", "Date"];
    const rows = inquiries.map((r) => [
      String(r.id || ""),
      String(r.inquiry_type || ""),
      String(r.name || ""),
      String(r.phone || ""),
      String(r.email || ""),
      String(r.doctor || r.specialty || r.subject || ""),
      String(r.created_at || ""),
    ]);
    const csv = [headers, ...rows]
      .map((line) => line.map((c) => `"${c.replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kalyan-leads-page-${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="adm-card adm-card-fill">
      {storage !== "mysql" && (
        <div className="adm-notice adm-notice-err">
          MySQL is not configured. Set <code>MYSQL_*</code> in <code>.env.local</code> and run <code>npm run db:seed</code> to store leads.
        </div>
      )}

      <div className="adm-toolbar">
        <div className="adm-tabs">
          <button
            type="button"
            className={`adm-btn adm-btn-sm ${activeTab === "inquiries" ? "adm-btn-dark" : ""}`}
            onClick={() => {
              setActiveTab("inquiries");
              setPage(1);
            }}
          >
            Bookings &amp; Contacts ({inquiriesTotal})
          </button>
          <button
            type="button"
            className={`adm-btn adm-btn-sm ${activeTab === "chatbot" ? "adm-btn-dark" : ""}`}
            onClick={() => {
              setActiveTab("chatbot");
              setPage(1);
            }}
          >
            Chatbot Assessments ({chatbotTotal})
          </button>
        </div>

        <div className="adm-toolbar-group" style={{ justifyContent: "flex-end" }}>
          <input
            type="text"
            className="adm-input"
            style={{ maxWidth: 220 }}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name or phone..."
          />
          {activeTab === "inquiries" && (
            <select
              className="adm-select"
              style={{ maxWidth: 185 }}
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Types</option>
              <option value="Appointment Booking">Appointment Booking</option>
              <option value="Contact Inquiry">Contact Inquiry</option>
              <option value="Treatment Quote Request">Treatment Quote</option>
              <option value="Medical Camp Registration">Camp Registration</option>
            </select>
          )}
          <button type="button" onClick={exportCsv} className="adm-btn adm-btn-sm">
            CSV
          </button>
          <button type="button" onClick={load} className="adm-btn adm-btn-dark adm-btn-sm">
            Refresh
          </button>
        </div>
      </div>

      <div className="adm-table-wrap">
        {loading ? (
          <p style={{ color: "#64748b", fontSize: 13.5 }}>Loading leads...</p>
        ) : activeTab === "inquiries" ? (
          <table className="adm-table">
            <thead>
              <tr>
                <th style={{ width: "22%" }}>Type</th>
                <th style={{ width: "22%" }}>Name</th>
                <th style={{ width: "18%" }}>Phone</th>
                <th className="adm-hide-tablet" style={{ width: "20%" }}>
                  Details
                </th>
                <th className="adm-hide-mobile" style={{ width: "8%" }}>
                  Mail
                </th>
                <th style={{ width: "10%" }}>View</th>
              </tr>
            </thead>
            <tbody>
              {inquiries.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: "#64748b", padding: 16 }}>
                    No inquiry submissions found.
                  </td>
                </tr>
              ) : (
                inquiries.map((inq, i) => (
                  <tr key={String(inq.id || i)}>
                    <td>
                      <span className="adm-badge adm-badge-blue">
                        {String(inq.inquiry_type || "")}
                      </span>
                    </td>
                    <td style={{ fontWeight: 600 }}>{String(inq.name || "-")}</td>
                    <td>{String(inq.phone || "-")}</td>
                    <td className="adm-hide-tablet">
                      {String(inq.doctor || inq.specialty || inq.subject || inq.message || "-")}
                    </td>
                    <td className="adm-hide-mobile">
                      <span className={`adm-badge ${inq.mail_sent ? "adm-badge-green" : "adm-badge-slate"}`}>
                        {inq.mail_sent ? "Sent" : "No"}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="adm-btn adm-btn-sm"
                        onClick={() => setSelected(inq)}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="adm-table">
            <thead>
              <tr>
                <th style={{ width: "26%" }}>Visitor</th>
                <th style={{ width: "22%" }}>Phone</th>
                <th className="adm-hide-mobile" style={{ width: "24%" }}>
                  Category / Condition
                </th>
                <th className="adm-hide-tablet" style={{ width: "16%" }}>
                  Status
                </th>
                <th style={{ width: "12%" }}>Answers</th>
              </tr>
            </thead>
            <tbody>
              {chatbot.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ color: "#64748b", padding: 16 }}>
                    No chatbot submissions recorded yet.
                  </td>
                </tr>
              ) : (
                chatbot.map((cb, idx) => (
                  <tr key={String(cb.id || idx)}>
                    <td style={{ fontWeight: 600 }}>{String(cb.visitor_name || "-")}</td>
                    <td>{String(cb.visitor_phone || "-")}</td>
                    <td className="adm-hide-mobile">
                      {String(cb.category || "-")} / {String(cb.condition_tag || "-")}
                    </td>
                    <td className="adm-hide-tablet">
                      {cb.is_partial ? "Partial" : "Complete"}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="adm-btn adm-btn-sm"
                        onClick={() => setSelected(cb)}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      <AdminPagination
        page={page}
        totalPages={activeTab === "inquiries" ? inquiriesTotalPages : chatbotTotalPages}
        totalItems={activeTab === "inquiries" ? inquiriesTotal : chatbotTotal}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(sz) => {
          setPageSize(sz);
          setPage(1);
        }}
      />

      {selected && (
        <div className="adm-modal-overlay" onClick={() => setSelected(null)}>
          <div className="adm-modal" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Submission Details</h3>
              <button type="button" className="adm-btn adm-btn-sm" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>
            <pre
              style={{
                background: "#0f172a",
                color: "#e2e8f0",
                padding: 16,
                borderRadius: 10,
                overflowX: "auto",
                fontSize: 12.5,
                lineHeight: 1.5,
              }}
            >
              {JSON.stringify(selected, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
