"use client";

import React from "react";

interface AdminPaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;
}

export function AdminPagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: AdminPaginationProps) {
  const safeTotalPages = Math.max(1, totalPages);
  const start = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalItems);

  // Build compact page window (max 5 numbered buttons)
  const pages: number[] = [];
  const half = 2;
  let from = Math.max(1, page - half);
  let to = Math.min(safeTotalPages, page + half);
  if (to - from < 4) {
    if (from === 1) to = Math.min(safeTotalPages, from + 4);
    else if (to === safeTotalPages) from = Math.max(1, to - 4);
  }
  for (let i = from; i <= to; i++) pages.push(i);

  return (
    <div className="adm-pagination">
      <div className="adm-pagination-info">
        Showing <strong>{start}</strong>–<strong>{end}</strong> of{" "}
        <strong>{totalItems}</strong>
      </div>

      <div className="adm-pagination-controls">
        {onPageSizeChange && (
          <select
            className="adm-select adm-select-compact"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label="Items per page"
          >
            <option value={6}>6 / page</option>
            <option value={8}>8 / page</option>
            <option value={12}>12 / page</option>
          </select>
        )}

        <button
          type="button"
          className="adm-btn adm-btn-sm"
          disabled={page <= 1}
          onClick={() => onPageChange(1)}
        >
          «
        </button>
        <button
          type="button"
          className="adm-btn adm-btn-sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Prev
        </button>

        <div className="adm-page-numbers">
          {pages.map((p) => (
            <button
              key={p}
              type="button"
              className={`adm-btn adm-btn-sm ${p === page ? "adm-btn-primary" : ""}`}
              onClick={() => onPageChange(p)}
            >
              {p}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="adm-btn adm-btn-sm"
          disabled={page >= safeTotalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </button>
        <button
          type="button"
          className="adm-btn adm-btn-sm"
          disabled={page >= safeTotalPages}
          onClick={() => onPageChange(safeTotalPages)}
        >
          »
        </button>
      </div>
    </div>
  );
}
