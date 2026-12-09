import React from "react";
import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="site-main" style={{ padding: "80px 20px", textAlign: "center" }}>
      <div className="container" style={{ maxWidth: 680, margin: "0 auto" }}>
        <p
          style={{
            fontSize: "0.9rem",
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "#e63946",
            marginBottom: 12,
          }}
        >
          404 — Page Not Found
        </p>
        <h1 style={{ fontSize: "2.25rem", fontWeight: 800, color: "#0f172a", marginBottom: 16 }}>
          The requested page could not be found
        </h1>
        <p style={{ color: "#475569", fontSize: "1.05rem", lineHeight: 1.65, marginBottom: 28 }}>
          Return to the Kalyan Hospital homepage or call our 24/7 orthopaedic helpline at{" "}
          <a href="tel:+919915048877" style={{ color: "#e63946", fontWeight: 700 }}>
            +91-99150-48877
          </a>
          .
        </p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
          <Link
            href="/"
            style={{
              backgroundColor: "#e63946",
              color: "#ffffff",
              padding: "12px 24px",
              borderRadius: 8,
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Back to Homepage
          </Link>
          <Link
            href="/appointment/"
            style={{
              backgroundColor: "#0f172a",
              color: "#ffffff",
              padding: "12px 24px",
              borderRadius: 8,
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Book Appointment
          </Link>
        </div>
      </div>
    </main>
  );
}
