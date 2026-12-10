"use client";

import React, { useEffect } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";

declare global {
  interface Window {
    kalyanTurnstileSiteKey?: string;
    kalyanRenderAllTurnstiles?: () => void;
    kalyanInitSiteUI?: () => void;
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          theme?: string;
          size?: string;
          callback?: () => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        }
      ) => string;
      getResponse: (widgetId?: string) => string;
      reset: (widgetId?: string) => void;
    };
  }
}

interface GlobalScriptsProps {
  turnstileSiteKey?: string;
}

/**
 * Loads global UI scripts (/assets/js/script.js, /chatbot/chatbot.js, optional Turnstile)
 * and attaches form validation + AJAX submission to /submit-inquiry.php.
 */
export function GlobalScripts({ turnstileSiteKey = "" }: GlobalScriptsProps) {
  const pathname = usePathname();

  useEffect(() => {
    const hasTurnstile = Boolean(turnstileSiteKey);

    if (hasTurnstile) {
      window.kalyanTurnstileSiteKey = turnstileSiteKey;
      window.kalyanRenderAllTurnstiles = () => {
        const ts = window.turnstile;
        const sitekey = window.kalyanTurnstileSiteKey;
        if (!sitekey || !ts || typeof ts.render !== "function") return;

        document.querySelectorAll<HTMLElement>(".cf-turnstile-slot").forEach((slot) => {
          if (slot.dataset.tsRendered === "1") return;
          slot.dataset.tsRendered = "1";

          const wrap = slot.closest(".kalyan-turnstile-wrap");
          const errBox = wrap?.querySelector<HTMLElement>(".kalyan-ts-error") || null;
          const form = slot.closest<HTMLFormElement>("form");

          try {
            const wid = ts.render(slot, {
              sitekey,
              theme: "light",
              size: "flexible",
              callback: () => {
                if (errBox) {
                  errBox.textContent = "";
                  errBox.style.display = "none";
                }
              },
              "expired-callback": () => {
                if (errBox) {
                  errBox.textContent =
                    "Security verification expired. Please check the box again.";
                  errBox.style.display = "block";
                }
              },
              "error-callback": () => {
                if (errBox) {
                  errBox.textContent =
                    "Security check could not load. Please retry.";
                  errBox.style.display = "block";
                }
              },
            });
            slot.dataset.tsWidgetId = wid;
            if (form) form.dataset.tsWidgetId = wid;
          } catch (err) {
            console.error("Turnstile render error:", err);
          }
        });
      };
    }

    const todayStr = new Date().toISOString().split("T")[0];
    document.querySelectorAll<HTMLInputElement>('input[type="date"]').forEach((dInput) => {
      if (!dInput.min) dInput.min = todayStr;
    });

    const pageLoadTime = String(Math.floor(Date.now() / 1000));
    const forms = Array.from(document.querySelectorAll("form"));
    const cleanups: Array<() => void> = [];

    for (const form of forms) {
      if (form.dataset.kalyanBound === "1") continue;
      form.dataset.kalyanBound = "1";

      if (form.method && form.method.toUpperCase() === "POST") {
        if (!form.querySelector('input[name="website_url"]')) {
          const trap = document.createElement("div");
          trap.style.cssText =
            "display:none!important;position:absolute;left:-9999px;width:0;height:0;overflow:hidden;";
          trap.setAttribute("aria-hidden", "true");
          trap.innerHTML =
            `<input type="text" name="website_url" tabindex="-1" autocomplete="off" value="">` +
            `<input type="hidden" name="form_time" value="${pageLoadTime}">`;
          form.appendChild(trap);
        }

        const action = (form.getAttribute("action") || "").toLowerCase();
        const isTarget =
          action.includes("contact-us") ||
          action.includes("submit-inquiry") ||
          form.classList.contains("kalyan-ajax-form");
        const hasPhone = Boolean(
          form.querySelector(
            'input[type="tel"], input[name="phone"], input[name="mobile"], input[name="phone_number"]'
          )
        );
        const hasName = Boolean(
          form.querySelector(
            'input[name="name"], input[name="patient_name"], input[name="full_name"]'
          )
        );

        if ((isTarget || (hasPhone && hasName)) && !action.includes("/admin") && form.id !== "searchForm") {
          const btn = form.querySelector<HTMLButtonElement | HTMLInputElement>(
            'button[type="submit"], input[type="submit"]'
          );

          let tsWrap = form.querySelector<HTMLElement>(".kalyan-turnstile-wrap");
          let tsErrBox = tsWrap?.querySelector<HTMLElement>(".kalyan-ts-error") || null;

          if (hasTurnstile && !tsWrap) {
            tsWrap = document.createElement("div");
            tsWrap.className = "kalyan-turnstile-wrap";
            tsWrap.innerHTML =
              '<div class="cf-turnstile-slot"></div><div class="kalyan-ts-error"></div>';
            tsErrBox = tsWrap.querySelector<HTMLElement>(".kalyan-ts-error");
            if (btn && btn.parentNode) {
              btn.parentNode.insertBefore(tsWrap, btn);
            } else {
              form.appendChild(tsWrap);
            }
          }

          const onSubmit = (e: Event) => {
            e.preventDefault();

            const origBtnHtml = btn
              ? btn instanceof HTMLButtonElement
                ? btn.innerHTML
                : btn.value
              : "";

            const nameInput = form.querySelector<HTMLInputElement>(
              'input[name="name"], input[name="patient_name"], input[name="full_name"]'
            );
            if (nameInput) {
              const nameVal = nameInput.value.trim();
              if (nameVal.length < 2 || /(.)\1{3,}/.test(nameVal)) {
                alert("Please enter a valid full name.");
                nameInput.focus();
                return;
              }
            }

            const phoneInput = form.querySelector<HTMLInputElement>(
              'input[type="tel"], input[name="phone"], input[name="mobile"], input[name="phone_number"]'
            );
            if (phoneInput) {
              const digits = phoneInput.value.replace(/[^0-9]/g, "");
              if (digits.length < 10 || (digits.length === 10 && !/^[6-9]/.test(digits))) {
                alert(
                  "Please enter a valid 10-digit mobile number starting with 6, 7, 8, or 9."
                );
                phoneInput.focus();
                return;
              }
            }

            const emailInput = form.querySelector<HTMLInputElement>(
              'input[type="email"], input[name="email"]'
            );
            if (emailInput && emailInput.value.trim() !== "") {
              const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
              if (!emailRegex.test(emailInput.value.trim())) {
                alert("Please enter a valid email address.");
                emailInput.focus();
                return;
              }
            }

            const dateInput = form.querySelector<HTMLInputElement>(
              'input[type="date"], input[name="date"], input[name="appointment_date"], input[name="preferred_date"]'
            );
            if (dateInput && dateInput.value && dateInput.value < todayStr) {
              alert(
                "Appointment date cannot be in the past. Please select today or a future date."
              );
              dateInput.focus();
              return;
            }

            let tsToken = "";
            if (hasTurnstile) {
              const wid = form.dataset.tsWidgetId;
              if (window.turnstile && wid) {
                try {
                  tsToken = window.turnstile.getResponse(wid) || "";
                } catch {
                  // ignore
                }
              }
              if (!tsToken) {
                const hiddenTs = form.querySelector<HTMLInputElement>(
                  'input[name="cf-turnstile-response"]'
                );
                tsToken = hiddenTs ? hiddenTs.value.trim() : "";
              }
              if (!tsToken) {
                if (tsErrBox) {
                  tsErrBox.textContent =
                    "Please complete the security verification check above before submitting.";
                  tsErrBox.style.display = "block";
                } else {
                  alert(
                    "Please complete the Cloudflare security verification before submitting."
                  );
                }
                tsWrap?.scrollIntoView({ behavior: "smooth", block: "center" });
                return;
              } else if (tsErrBox) {
                tsErrBox.textContent = "";
                tsErrBox.style.display = "none";
              }
            }

            if (btn) {
              btn.disabled = true;
              if (btn instanceof HTMLButtonElement) {
                btn.innerHTML =
                  '<i class="fa-solid fa-circle-notch fa-spin me-2"></i> Submitting...';
              }
            }

            const formData = new FormData(form);
            formData.append("is_ajax", "1");
            if (hasTurnstile && tsToken) {
              formData.set("cf-turnstile-response", tsToken);
            }
            if (!formData.has("source_page")) {
              formData.append("source_page", window.location.href);
            }

            fetch("/submit-inquiry.php", {
              method: "POST",
              headers: { "X-Requested-With": "XMLHttpRequest" },
              body: formData,
            })
              .then((res) => res.json())
              .then((data: { success?: boolean; message?: string }) => {
                if (data && data.success) {
                  form.innerHTML = `
                    <div style="background:#f0fdf4; border:1.5px solid #86efac; border-radius:14px; padding:28px 20px; text-align:center;">
                      <div style="width:52px; height:52px; background:#dcfce7; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; margin-bottom:12px;">
                        <i class="fa-solid fa-circle-check" style="color:#16a34a; font-size:1.75rem;"></i>
                      </div>
                      <h4 style="color:#14532d; font-size:1.15rem; font-weight:700; margin:0 0 8px;">Appointment Request Received!</h4>
                      <p style="color:#166534; font-size:0.9rem; margin:0 0 14px; line-height:1.55;">${
                        data.message ||
                        "Thank you! Our care coordinator will call you within 15 minutes to confirm your appointment."
                      }</p>
                      <span style="display:inline-block; font-size:0.8rem; color:#15803d; background:#dcfce7; padding:4px 12px; border-radius:20px; font-weight:600;">Direct Helpline: +91 99150-48877</span>
                    </div>
                  `;
                } else {
                  alert(
                    (data && data.message) ||
                      "Could not submit your request. Please call +91-99150-48877."
                  );
                  if (window.turnstile && form.dataset.tsWidgetId) {
                    try {
                      window.turnstile.reset(form.dataset.tsWidgetId);
                    } catch {
                      // ignore
                    }
                  }
                  if (btn) {
                    btn.disabled = false;
                    if (btn instanceof HTMLButtonElement) btn.innerHTML = origBtnHtml;
                  }
                }
              })
              .catch(() => {
                alert(
                  "Could not submit your request right now. Please try again or call +91 99150-48877 directly."
                );
                if (window.turnstile && form.dataset.tsWidgetId) {
                  try {
                    window.turnstile.reset(form.dataset.tsWidgetId);
                  } catch {
                    // ignore
                  }
                }
                if (btn) {
                  btn.disabled = false;
                  if (btn instanceof HTMLButtonElement) btn.innerHTML = origBtnHtml;
                }
              });
          };

          form.addEventListener("submit", onSubmit);
          cleanups.push(() => form.removeEventListener("submit", onSubmit));
        }
      }
    }

    if (hasTurnstile && typeof window.kalyanRenderAllTurnstiles === "function") {
      window.kalyanRenderAllTurnstiles();
    }
    if (typeof window.kalyanInitSiteUI === "function") {
      window.kalyanInitSiteUI();
    }

    return () => {
      for (const fn of cleanups) fn();
    };
  }, [pathname, turnstileSiteKey]);

  return (
    <>
      <Script src="/assets/js/script.js?v=1794994878" strategy="afterInteractive" />
      <Script src="/chatbot/chatbot.js" strategy="afterInteractive" />
      {Boolean(turnstileSiteKey) && (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=kalyanRenderAllTurnstiles"
          strategy="afterInteractive"
        />
      )}
    </>
  );
}
