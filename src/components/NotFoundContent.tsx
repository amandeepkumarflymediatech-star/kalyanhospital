import React from "react";
import Link from "next/link";

const QUICK_LINKS = [
  {
    href: "/knee-replacement/",
    title: "Robotic Knee Replacement",
    desc: "CT-free precision knee surgery for faster recovery",
  },
  {
    href: "/endoscopic-spine-surgery/",
    title: "Endoscopic Spine Surgery",
    desc: "Minimally invasive spine & disc pain relief",
  },
  {
    href: "/hi-tech-laboratory-and-diagnostic-centre/",
    title: "Hi-Tech Lab & Diagnostics",
    desc: "MRI, CT Scan, Digital X-Ray, Ultrasound & Pathology",
  },
  {
    href: "/our-team/",
    title: "Our Orthopaedic Team",
    desc: "Meet Dr. Rajinder Singh, Dr. Vikas Anand & specialists",
  },
  {
    href: "/knee-health-assessment/",
    title: "Knee Health Assessment",
    desc: "Take a quick free 1-minute knee evaluation",
  },
  {
    href: "/contact-us/",
    title: "Contact & Emergency",
    desc: "Div. No. 3 Chowk, Samrala Road, Ludhiana (24x7 Care)",
  },
];

export function NotFoundContent() {
  return (
    <main
      className="site-main"
      style={{
        background: "linear-gradient(180deg, #f8fafc 0%, #ffffff 60%, #fff5f5 100%)",
        padding: "56px 16px 72px",
      }}
    >
      <div style={{ maxWidth: 920, margin: "0 auto" }}>
        <section
          style={{
            background: "#ffffff",
            borderRadius: 24,
            border: "1px solid #e2e8f0",
            boxShadow: "0 18px 45px -20px rgba(15, 23, 42, 0.14)",
            padding: "44px 28px",
            textAlign: "center",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 14px",
              borderRadius: 999,
              backgroundColor: "#fef2f2",
              border: "1px solid #fecaca",
              color: "#b91c1c",
              fontSize: "0.78rem",
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              marginBottom: 18,
            }}
          >
            404 — Page Not Found
          </div>

          <div
            aria-hidden="true"
            style={{
              fontFamily: "Montserrat, sans-serif",
              fontSize: "clamp(4rem, 11vw, 6.25rem)",
              fontWeight: 800,
              lineHeight: 1,
              letterSpacing: "-0.04em",
              color: "#db261d",
              marginBottom: 12,
            }}
          >
            404
          </div>

          <h1
            style={{
              fontFamily: "Montserrat, sans-serif",
              fontSize: "clamp(1.5rem, 3.2vw, 2.25rem)",
              fontWeight: 700,
              color: "#0f172a",
              marginBottom: 14,
              lineHeight: 1.25,
            }}
          >
            Sorry, we couldn&apos;t find the page you requested
          </h1>

          <p
            style={{
              color: "#475569",
              fontSize: "1.02rem",
              lineHeight: 1.65,
              maxWidth: 620,
              margin: "0 auto 28px",
            }}
          >
            The URL may be misspelled, moved, or no longer available. Use the buttons
            below to return to Kalyan Hospital or reach our 24/7 orthopaedic &amp;
            emergency helpline at{" "}
            <a
              href="tel:+919915048877"
              style={{ color: "#db261d", fontWeight: 700, textDecoration: "none" }}
            >
              +91-99150-48877
            </a>
            .
          </p>

          <div
            style={{
              display: "flex",
              gap: 12,
              justifyContent: "center",
              flexWrap: "wrap",
              marginBottom: 8,
            }}
          >
            <Link
              href="/"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#db261d",
                color: "#ffffff",
                padding: "13px 26px",
                borderRadius: 10,
                fontWeight: 700,
                fontSize: "0.95rem",
                textDecoration: "none",
                boxShadow: "0 8px 20px -6px rgba(219, 38, 29, 0.45)",
              }}
            >
              Back to Homepage
            </Link>
            <Link
              href="/appointment/"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#0f172a",
                color: "#ffffff",
                padding: "13px 26px",
                borderRadius: 10,
                fontWeight: 700,
                fontSize: "0.95rem",
                textDecoration: "none",
              }}
            >
              Book Appointment
            </Link>
            <a
              href="tel:+919915048877"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#ffffff",
                color: "#0f172a",
                border: "1.5px solid #cbd5e1",
                padding: "12px 22px",
                borderRadius: 10,
                fontWeight: 600,
                fontSize: "0.95rem",
                textDecoration: "none",
              }}
            >
              Call +91-99150-48877
            </a>
          </div>
        </section>

        <section style={{ marginTop: 28 }}>
          <h2
            style={{
              fontFamily: "Montserrat, sans-serif",
              fontSize: "1.1rem",
              fontWeight: 700,
              color: "#1e293b",
              textAlign: "center",
              marginBottom: 16,
            }}
          >
            Popular Departments &amp; Quick Links
          </h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
              gap: 14,
            }}
          >
            {QUICK_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  display: "block",
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: 14,
                  padding: "16px 18px",
                  textDecoration: "none",
                  boxShadow: "0 2px 10px rgba(15, 23, 42, 0.04)",
                }}
              >
                <div
                  style={{
                    fontFamily: "Montserrat, sans-serif",
                    fontSize: "0.98rem",
                    fontWeight: 700,
                    color: "#0f172a",
                    marginBottom: 4,
                  }}
                >
                  {item.title}
                </div>
                <div style={{ fontSize: "0.86rem", color: "#64748b", lineHeight: 1.45 }}>
                  {item.desc}
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
