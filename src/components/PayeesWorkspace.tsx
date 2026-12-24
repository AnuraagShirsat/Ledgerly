"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { TotalsMatchStatus } from "@/types";
import { ExpensePieChart, type PieSlice } from "./ExpensePieChart";
import { RankedPayeeList, type RankedPayeeRow } from "./RankedPayeeList";
import {
  StatementSelector,
  type StatementOption,
} from "./StatementSelector";

interface ApiStatementSummary {
  id: string;
  status: string;
  uploaded_at: string;
  totals_match_status: TotalsMatchStatus;
}

interface ApiPayeesResponse {
  payees: {
    id: string;
    display_name: string;
    total: number;
    count: number;
  }[];
  cash_total: number;
}

interface ApiSingleStatementResponse {
  statement: {
    id: string;
    extracted_total_debit: number | null;
    totals_match_status: TotalsMatchStatus;
  };
}

const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});

const DATE_LABEL_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
});

const MATCH_STATUS_META: Record<
  TotalsMatchStatus,
  { label: string; icon: string; tone: string }
> = {
  matches: { label: "Matches", icon: "✓", tone: "text-celadon" },
  mismatch: { label: "Does not match", icon: "!", tone: "text-warn" },
  unverifiable: { label: "Could not verify", icon: "?", tone: "text-warn" },
};

/**
 * Ranked List screen workspace: statement selector, total spent,
 * single-statement verification status, ranked payee list, and pie chart.
 */
export function PayeesWorkspace() {
  const router = useRouter();
  const [selectedStatement, setSelectedStatement] = useState<string | "all">(
    "all"
  );

  const [statements, setStatements] = useState<ApiStatementSummary[]>([]);
  const [statementsLoading, setStatementsLoading] = useState(true);
  const [statementsError, setStatementsError] = useState<string | null>(null);

  const [payees, setPayees] = useState<RankedPayeeRow[]>([]);
  const [cashTotal, setCashTotal] = useState(0);
  const [payeesLoading, setPayeesLoading] = useState(true);
  const [payeesError, setPayeesError] = useState<string | null>(null);

  const [singleStatementTotal, setSingleStatementTotal] = useState<
    number | null
  >(null);
  const [singleStatementMatch, setSingleStatementMatch] =
    useState<TotalsMatchStatus | null>(null);

  const loadStatements = useCallback(async () => {
    setStatementsLoading(true);
    setStatementsError(null);
    try {
      const response = await fetch("/api/statements", { cache: "no-store" });
      if (!response.ok) {
        setStatementsError("Couldn't load statements");
        setStatementsLoading(false);
        return;
      }
      const body = (await response.json()) as {
        statements: ApiStatementSummary[];
      };
      setStatements(body.statements ?? []);
      setStatementsLoading(false);
    } catch {
      setStatementsError("Couldn't load statements");
      setStatementsLoading(false);
    }
  }, []);

  const loadPayees = useCallback(async (statementId: string | "all") => {
    setPayeesLoading(true);
    setPayeesError(null);

    const query =
      statementId === "all"
        ? "/api/payees"
        : `/api/payees?statement_id=${encodeURIComponent(statementId)}`;

    try {
      const payeesPromise = fetch(query, { cache: "no-store" });
      const statementPromise =
        statementId === "all"
          ? Promise.resolve(null)
          : fetch(`/api/statements/${encodeURIComponent(statementId)}`, {
              cache: "no-store",
            });

      const [payeesRes, statementRes] = await Promise.all([
        payeesPromise,
        statementPromise,
      ]);

      if (!payeesRes.ok) {
        setPayeesError("Couldn't load ranked payees.");
        setPayeesLoading(false);
        return;
      }

      const payeesBody = (await payeesRes.json()) as ApiPayeesResponse;
      setPayees(
        (payeesBody.payees ?? []).map((item) => ({
          id: item.id,
          displayName: item.display_name,
          total: item.total,
          count: item.count,
        }))
      );
      setCashTotal(payeesBody.cash_total ?? 0);

      if (statementRes && statementRes.ok) {
        const stmtBody =
          (await statementRes.json()) as ApiSingleStatementResponse;
        setSingleStatementTotal(stmtBody.statement.extracted_total_debit);
        setSingleStatementMatch(stmtBody.statement.totals_match_status);
      } else {
        setSingleStatementTotal(null);
        setSingleStatementMatch(null);
      }

      setPayeesLoading(false);
    } catch {
      setPayeesError("Network error while loading ranked payees.");
      setPayeesLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadStatements();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadStatements]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPayees(selectedStatement);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedStatement, loadPayees]);

  const statementOptions: StatementOption[] = useMemo(
    () =>
      statements.map((stmt) => ({
        id: stmt.id,
        label: DATE_LABEL_FORMATTER.format(new Date(stmt.uploaded_at)),
      })),
    [statements]
  );

  const totalSpent = useMemo(() => {
    const payeeSum = payees.reduce((sum, p) => sum + p.total, 0);
    return Math.round((payeeSum + cashTotal) * 100) / 100;
  }, [payees, cashTotal]);

  const pieSlices: PieSlice[] = useMemo(
    () => [
      ...(cashTotal > 0 ? [{ label: "Cash", value: cashTotal }] : []),
      ...payees.map((p) => ({ label: p.displayName, value: p.total })),
    ],
    [payees, cashTotal]
  );

  const selectedMatchMeta =
    selectedStatement !== "all" && singleStatementMatch
      ? MATCH_STATUS_META[singleStatementMatch]
      : null;

  return (
    <div className="flex flex-col gap-[var(--token-space-6)]">
      <div className="flex flex-col gap-[var(--token-space-4)] border-b border-hairline pb-[var(--token-space-4)] sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-[var(--token-space-1)]">
          <span className="font-data text-[length:var(--token-text-sm)] text-muted">
            Total spent
          </span>
          <h1 className="font-display text-[length:var(--token-text-2xl)] font-semibold leading-[var(--token-leading-tight)] tabular-nums text-ink">
            {INR_FORMATTER.format(totalSpent)}
          </h1>
          {selectedStatement !== "all" && selectedMatchMeta ? (
            <div className="mt-[var(--token-space-1)] flex flex-wrap items-center gap-[var(--token-space-3)]">
              <span className="font-data text-[length:var(--token-text-sm)] tabular-nums text-muted">
                Statement debits:{" "}
                {singleStatementTotal !== null
                  ? INR_FORMATTER.format(singleStatementTotal)
                  : "—"}
              </span>
              <span
                className={`font-data text-[length:var(--token-text-sm)] font-medium ${selectedMatchMeta.tone}`}
              >
                [{selectedMatchMeta.icon}] {selectedMatchMeta.label}
              </span>
              <Link
                href={`/review/${selectedStatement}`}
                className="font-data text-[length:var(--token-text-sm)] text-muted underline hover:text-ink focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2"
              >
                Review rows
              </Link>
            </div>
          ) : null}
        </div>

        <StatementSelector
          statements={statementOptions}
          selected={selectedStatement}
          onChange={setSelectedStatement}
          disabled={statementsLoading}
          error={statementsError}
          onRetry={() => void loadStatements()}
        />
      </div>

      <div className="grid grid-cols-1 gap-[var(--token-space-6)] min-[900px]:grid-cols-[3fr_2fr] min-[900px]:items-start">
        <RankedPayeeList
          payees={payees}
          cashTotal={cashTotal}
          onSelectPayee={(id) => router.push(`/payees/${id}`)}
          loading={payeesLoading}
          error={payeesError}
          onRetry={() => void loadPayees(selectedStatement)}
        />

        <ExpensePieChart slices={pieSlices} loading={payeesLoading} />
      </div>
    </div>
  );
}
