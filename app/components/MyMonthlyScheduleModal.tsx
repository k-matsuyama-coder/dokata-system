"use client";

import { fetchAllRows } from "@/lib/fetchAllRows";


import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  createSignedUrlMap,
  openAssignmentFile,
} from "@/lib/storageSignedUrls";
import { getJapanDate, getJapanMonth } from "@/lib/japanDate";

type CalendarEmployee = {
  id: string;
  name: string;
  company_name: string | null;
};

type SiteMember = {
  id: string;
  assignment_id: string;
  work_date: string;
  employee_name: string;
};

type DailyInfo = {
  id: string;
  assignment_id: string;
  work_date: string;
  detail: string | null;
};

type Assignment = {
  id: string;
  site_name: string | null;
  contractor_name: string | null;
  shift_type: string | null;
  manager_name: string | null;
  contact_phone: string | null;
  address: string | null;
  meeting_time: string | null;
  construction_type: string | null;
  start_date: string | null;
  end_date: string | null;
};

type AssignmentFile = {
  id: string;
  assignment_id: string;
  file_name: string;
  file_url: string;
  file_path: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  employeeName: string;
  organizationId: string | null;
  role: string | null;
};

function getErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return String(error);
}

export default function MyMonthlyScheduleModal({
  open,
  onClose,
  employeeName,
  organizationId,
  role,
}: Props) {
  const [month, setMonth] = useState(() => getJapanMonth());
  const isAdmin = role === "admin";
  const [eventsByDate, setEventsByDate] = useState<Record<string, string>>({});
  const [selectedEvent, setSelectedEvent] = useState<{ date: string; text: string } | null>(null);
  const eventDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    setSelectedEvent(null);
  }, [open, month, organizationId, isAdmin]);

  useEffect(() => {
    if (!selectedEvent || !open || !isAdmin) return;
    const dialog = eventDialogRef.current;
    if (!dialog) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [selectedEvent, open, isAdmin]);

const [eventsLoading, setEventsLoading] = useState(false);
const [eventsError, setEventsError] = useState("");
const [employees, setEmployees] = useState<
  CalendarEmployee[]
>([]);
const [selectedEmployee, setSelectedEmployee] = useState("");
  const [members, setMembers] = useState<SiteMember[]>([]);
  const [allMembers, setAllMembers] = useState<SiteMember[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assignmentFiles, setAssignmentFiles] = useState<AssignmentFile[]>([]);
  const [dailyInfos, setDailyInfos] = useState<DailyInfo[]>([]);
  const [selectedSchedule, setSelectedSchedule] = useState<{
    assignment: Assignment;
    workDate: string;
  } | null>(null);

  const days = useMemo(() => {
    const [year, monthNum] = month.split("-").map(Number);
  
    const firstDay = new Date(year, monthNum - 1, 1);
    const lastDayNumber = new Date(year, monthNum, 0).getDate();
    const lastDay = new Date(year, monthNum - 1, lastDayNumber);
  
    const previousMonthDays = firstDay.getDay();
    const nextMonthDays = 6 - lastDay.getDay();
    const totalDays =
      previousMonthDays + lastDayNumber + nextMonthDays;
  
    return Array.from({ length: totalDays }, (_, index) => {
      const date = new Date(
        year,
        monthNum - 1,
        1 - previousMonthDays + index
      );
  
      const dateYear = date.getFullYear();
      const dateMonth = String(date.getMonth() + 1).padStart(2, "0");
      const dateDay = String(date.getDate()).padStart(2, "0");
  
      return `${dateYear}-${dateMonth}-${dateDay}`;
    });
  }, [month]);

  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const [employeeError, setEmployeeError] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  useEffect(() => {
    setEventsByDate({});
    setEventsError("");
    setEventsLoading(false);
  
    if (!open || !isAdmin || !organizationId || days.length === 0) return;
  
    let cancelled = false;
    const controller = new AbortController();
  
    setEventsLoading(true);
  
    const loadEvents = async () => {
      try {
        const { data, error } = await fetchAllRows((from, to) =>
          supabase
            .from("assignment_date_memos")
            .select("work_date, event_text")
            .eq("organization_id", organizationId)
            .gte("work_date", days[0])
            .lte("work_date", days[days.length - 1])
            .order("work_date", { ascending: true })
            .range(from, to)
            .abortSignal(controller.signal)
        );
  
        if (error) throw error;
        if (cancelled) return;
  
        setEventsByDate(
          Object.fromEntries(
            (data ?? []).map((row) => [
              row.work_date,
              row.event_text ?? "",
            ])
          )
        );
      } catch (error) {
        if (!cancelled) {
          setEventsError(`行事取得失敗: ${getErrorMessage(error)}`);
        }
      } finally {
        if (!cancelled) setEventsLoading(false);
      }
    };
  
    void loadEvents();
  
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [open, isAdmin, organizationId, days]);

  // 社員一覧は月・選択した名前に依存させない。
  useEffect(() => {
    if (!open || !isAdmin || !organizationId) return;
    let cancelled = false;
    setEmployeeError("");
    const loadEmployees = async () => {
      try {
        const { data, error } = await fetchAllRows((pageFrom, pageTo) => supabase.from("employees")
          .select("id, name, company_name")
          .eq("organization_id", organizationId).order("name")
.order("id", { ascending: true }).range(pageFrom, pageTo));
        if (error) throw error;
        if (!cancelled) setEmployees(data ?? []);
      } catch (error) {
        if (!cancelled) setEmployeeError(`社員一覧取得失敗: ${getErrorMessage(error)}`);
      }
    };
    void loadEmployees();
    return () => { cancelled = true; };
  }, [open, isAdmin, organizationId]);

  // カレンダーは本人の配置と現場情報だけで表示する。
  useEffect(() => {
    setSelectedSchedule(null);
    setMembers([]);
    setAssignments([]);
    setScheduleError("");
    if (!open || !employeeName || !organizationId) return;
    let cancelled = false;
    setScheduleLoading(true);
    const loadSchedule = async () => {
      try {
        const { data, error } = await fetchAllRows((pageFrom, pageTo) => supabase.from("assignment_site_members")
          .select("id, assignment_id, work_date, employee_name")
          .eq("organization_id", organizationId)
          .eq("employee_name", isAdmin ? selectedEmployee || employeeName : employeeName)
          .gte("work_date", days[0]).lte("work_date", days[days.length - 1])
.order("id", { ascending: true }).range(pageFrom, pageTo));
        if (error) throw error;
        if (cancelled) return;
        const ownMembers = data ?? [];
        const ids = Array.from(new Set(ownMembers.map((member) => member.assignment_id)));
        if (ids.length === 0) return;
        const result = await fetchAllRows((pageFrom, pageTo) => supabase.from("assignments")
          .select("id, site_name, contractor_name, shift_type, manager_name, contact_phone, address, meeting_time, construction_type, start_date, end_date")
          .eq("organization_id", organizationId).in("id", ids)
.order("id", { ascending: true }).range(pageFrom, pageTo));
        if (result.error) throw result.error;
        if (cancelled) return;
        setMembers(ownMembers);
        setAssignments(result.data ?? []);
      } catch (error) {
        if (!cancelled) setScheduleError(`予定取得失敗: ${getErrorMessage(error)}`);
      } finally {
        if (!cancelled) setScheduleLoading(false);
      }
    };
    void loadSchedule();
    return () => { cancelled = true; };
  }, [open, days, selectedEmployee, employeeName, organizationId, isAdmin]);

  // 詳細は選択した現場・日付だけを取得する。
  useEffect(() => {
    setAllMembers([]);
    setDailyInfos([]);
    setAssignmentFiles([]);
    setDetailError("");
    if (!open || !selectedSchedule || !organizationId) return;
    let cancelled = false;
    setDetailLoading(true);
    const { assignment, workDate } = selectedSchedule;
    const loadDetails = async () => {
      try {
        const [dailyResult, memberResult, fileResult] = await Promise.all([
          fetchAllRows((pageFrom, pageTo) => supabase.from("assignment_site_daily_infos")
            .select("id, assignment_id, work_date, detail")
            .eq("organization_id", organizationId)
            .eq("assignment_id", assignment.id).eq("work_date", workDate)
.order("id", { ascending: true }).range(pageFrom, pageTo)),
          fetchAllRows((pageFrom, pageTo) => supabase.from("assignment_site_members")
            .select("id, assignment_id, work_date, employee_name")
            .eq("organization_id", organizationId)
            .eq("assignment_id", assignment.id).eq("work_date", workDate)
.order("id", { ascending: true }).range(pageFrom, pageTo)),
          fetchAllRows((pageFrom, pageTo) => supabase.from("assignment_files")
            .select("id, assignment_id, file_name, file_path")
            .eq("organization_id", organizationId).eq("assignment_id", assignment.id)
.order("id", { ascending: true }).range(pageFrom, pageTo)),
        ]);
        if (cancelled) return;
        const errors = [dailyResult.error, memberResult.error, fileResult.error]
          .filter(Boolean).map(getErrorMessage);
        setDailyInfos(dailyResult.data ?? []);
        setAllMembers(memberResult.data ?? []);
        if (errors.length) setDetailError(errors.join(" / "));
        // URL発行を待たず、取得済みの作業内容・メンバーを表示する。
        const files = fileResult.data ?? [];
        const urls = await createSignedUrlMap("assignment-files", files.map((file) => file.file_path));
        if (cancelled) return;
        setAssignmentFiles(files.map((file) => ({ ...file, file_url: urls[file.file_path] ?? "" })));
      } catch (error) {
        if (!cancelled) setDetailError(`詳細取得失敗: ${getErrorMessage(error)}`);
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    };
    void loadDetails();
    return () => { cancelled = true; };
  }, [open, selectedSchedule, organizationId]);

  const selectedMembers = useMemo(() => {
    if (!selectedSchedule) return [];

    return allMembers.filter(
      (member) =>
        member.assignment_id === selectedSchedule.assignment.id &&
        member.work_date === selectedSchedule.workDate
    );
  }, [selectedSchedule, allMembers]);

  const selectedDailyInfo = useMemo(() => {
    if (!selectedSchedule) return null;
  
    return (
      dailyInfos.find(
        (dailyInfo) =>
          dailyInfo.assignment_id === selectedSchedule.assignment.id &&
          dailyInfo.work_date === selectedSchedule.workDate
      ) ?? null
    );
  }, [selectedSchedule, dailyInfos]);

  const selectedFiles = useMemo(() => {
    if (!selectedSchedule) return [];
  
    return assignmentFiles.filter(
      (file) => file.assignment_id === selectedSchedule.assignment.id
    );
  }, [selectedSchedule, assignmentFiles]);

  const employeesByCompany = useMemo(() => {
    const groups = new Map<string, CalendarEmployee[]>();
    employees.forEach((employee) => {
      const company = employee.company_name?.trim() || "";
      const group = groups.get(company) ?? [];
      group.push(employee);
      groups.set(company, group);
    });
    return Array.from(groups.entries())
      .sort(([a], [b]) => {
        if (!a) return b ? 1 : 0;
        if (!b) return -1;
        return a.localeCompare(b, "ja");
      })
      .map(([company, members]) => ({
        company,
        label: company || "所属会社未設定",
        members: [...members].sort((a, b) => a.name.localeCompare(b.name, "ja")),
      }));
  }, [employees]);

  const today = getJapanDate();

  if (!open) return null;

  const getSchedulesByDate = (date: string) => {
    return members
      .filter((member) => member.work_date === date)
      .map((member) =>
        assignments.find((assignment) => assignment.id === member.assignment_id)
      )
      .filter((assignment): assignment is Assignment => Boolean(assignment))
      .sort((a, b) => {
        const aIsNight = a.shift_type === "night";
        const bIsNight = b.shift_type === "night";
  
        if (aIsNight === bIsNight) {
          return 0;
        }
  
        return aIsNight ? 1 : -1;
      });
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0,0,0,0.45)",
        zIndex: 99999,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "calc(100vw - 24px)",
          maxWidth: 900,
          maxHeight: "90vh",
          overflowY: "auto",
          overflowX: "hidden",
          backgroundColor: "#fff",
          borderRadius: 16,
          padding: 12,
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "center",
            marginBottom: 12,
          }}
        >
          <h2 style={{ margin: 0 }}>自分の番割カレンダー</h2>

          <button
            type="button"
            onClick={onClose}
            style={{
              border: "none",
              backgroundColor: "#111",
              color: "#fff",
              borderRadius: 8,
              padding: "8px 12px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            閉じる
          </button>
        </div>

        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          style={{
            padding: 10,
            border: "1px solid #ccc",
            borderRadius: 8,
            marginBottom: 12,
            fontSize: 16,
          }}
        />

{isAdmin && (
  <select
  value={selectedEmployee || employeeName}
    onChange={(e) => setSelectedEmployee(e.target.value)}
    style={{
      padding: 10,
      border: "1px solid #ccc",
      borderRadius: 8,
      marginBottom: 12,
      marginLeft: 12,
      fontSize: 16,
    }}
  >
    {employeesByCompany.map((group) => (
      <optgroup key={group.company} label={group.label}>
        {group.members.map((employee) => (
          <option key={employee.id} value={employee.name}>
            {employee.name}
          </option>
        ))}
      </optgroup>
    ))}
  </select>
)}

        {scheduleLoading && <p role="status">予定を読み込み中…</p>}
        {scheduleError && <p role="alert">{scheduleError}</p>}
        {employeeError && <p role="alert">{employeeError}</p>}
        {isAdmin && eventsLoading && (
  <p role="status">行事を読み込み中…</p>
)}
{isAdmin && eventsError && (
  <p role="alert" style={{ color: "#b91c1c" }}>
    {eventsError}
  </p>
)}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
            gap: 4,
            width: "100%",
          }}
        >
          {["日", "月", "火", "水", "木", "金", "土"].map((dayLabel) => (
            <div
              key={dayLabel}
              style={{
                fontWeight: 800,
                textAlign: "center",
                padding: 8,
                backgroundColor: "#f3f4f6",
                borderRadius: 8,
              }}
            >
              {dayLabel}
            </div>
          ))}

          {days.map((date) => {
            const schedules = getSchedulesByDate(date);
            const day = new Date(date).getDay();
            const isCurrentMonth = date.startsWith(month);

            return (
              <div
                key={date}
                style={{
                  minHeight: 90,
                  minWidth: 0,
                  border: date === today ? "3px solid #2563eb" : "1px solid #ddd",
                  borderRadius: 10,
                  padding: 6,
                  backgroundColor: !isCurrentMonth
  ? "#f3f4f6"
  : day === 0
  ? "#fff7f7"
  : day === 6
  ? "#f7fbff"
  : "#fff",
opacity: isCurrentMonth ? 1 : 0.7,
                }}
              >
                <div
                  style={{
                    fontWeight: 800,
                    fontSize: date === today ? 20 : 16,
                    marginBottom: 6,
                    color:
  date === today
    ? "#2563eb"
    : day === 0
    ? "#d11a2a"
    : day === 6
    ? "#2563eb"
    : "#111",
                  }}
                >
                  {isCurrentMonth
  ? Number(date.slice(-2))
  : `${Number(date.slice(5, 7))}/${Number(date.slice(-2))}`}
                </div>

                <div style={{ display: "grid", gap: 4 }}>
                {isAdmin && eventsByDate[date]?.trim() && (
    <button
      type="button"
      onClick={() => setSelectedEvent({ date, text: eventsByDate[date] })}
      aria-label={`${date}の行事の詳細を表示`}
      style={{
        display: "block",
        width: "100%",
        minWidth: 0,
        padding: "5px 2px",
        boxSizing: "border-box",
        borderRadius: 6,
        backgroundColor: "#fef3c7",
        border: "1px solid #fcd34d",
        color: "#713f12",
        fontSize: 11,
        fontWeight: 700,
        lineHeight: 1.4,
        whiteSpace: "nowrap",
        textAlign: "center",
        cursor: "pointer",
      }}
    >
      行事
    </button>
  )}


  {schedules.map((assignment) => (
                    <div
                      key={`${date}-${assignment.id}`}
                      onClick={() =>
                        setSelectedSchedule({
                          assignment,
                          workDate: date,
                        })
                      }
                      style={{
                        padding: "4px 5px",
                        borderRadius: 8,
                        overflow: "hidden",
                        minWidth: 0,
                        backgroundColor:
                          assignment.shift_type === "night" ? "#374151" : "#dcfce7",
                        color:
                          assignment.shift_type === "night" ? "#fff" : "#166534",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      <div
                        style={{
                          whiteSpace: "normal",
                          overflow: "hidden",
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          fontSize: 10,
                          lineHeight: 1.25,
                        }}
                      >
                        {assignment.site_name || "-"}
                      </div>

                      <div
                        style={{
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          fontSize: 9,
                          opacity: 0.8,
                          marginTop: 2,
                        }}
                      >
                        {assignment.contractor_name || "-"} /{" "}
                        {assignment.shift_type === "night" ? "夜" : "昼"}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {selectedEvent && isAdmin && (
          <dialog
            ref={eventDialogRef}
            aria-labelledby="calendar-event-title"
            onCancel={event => { event.preventDefault(); setSelectedEvent(null); }}
            onClick={event => {
              event.stopPropagation();
              if (event.target !== event.currentTarget) return;
              const box = event.currentTarget.getBoundingClientRect();
              if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) setSelectedEvent(null);
            }}
            style={{ width: "calc(100vw - 32px)", maxWidth: 420, maxHeight: "80dvh", margin: "auto", padding: 20, boxSizing: "border-box", border: "1px solid #fde68a", borderRadius: 16, background: "#fff", color: "#111", overflowY: "auto", boxShadow: "0 20px 60px rgba(0,0,0,.25)" }}
          >
            <h3 id="calendar-event-title" style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 700 }}>行事の詳細</h3>
            <p style={{ margin: "0 0 16px", color: "#64748b", fontSize: 13 }}>{selectedEvent.date.replaceAll("-", "/")}</p>
            <div style={{ padding: 14, borderRadius: 10, background: "#fffbeb", color: "#713f12", fontSize: 14, lineHeight: 1.8, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{selectedEvent.text}</div>
            <button autoFocus type="button" onClick={() => setSelectedEvent(null)} style={{ display: "block", marginTop: 18, marginLeft: "auto", border: 0, borderRadius: 8, background: "#172d47", color: "#fff", padding: "10px 20px", fontSize: 14, cursor: "pointer" }}>閉じる</button>
          </dialog>
        )}



        {selectedSchedule && (
          <div
            onClick={() => setSelectedSchedule(null)}
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0,0,0,0.45)",
              display: "flex",
              justifyContent: "center",
              alignItems: "flex-start",
              overflowY: "auto",
              zIndex: 100000,
              padding: 16,
            }}
          >
            <div
  onClick={(e) => e.stopPropagation()}
  style={{
    width: "100%",
    maxWidth: 520,
    maxHeight: "calc(100vh - 32px)",
    overflowY: "auto",
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    display: "grid",
    gap: 10,
    boxSizing: "border-box",
  }}
>
              <h2 style={{ margin: 0 }}>{selectedSchedule.assignment.site_name}</h2>
              {detailLoading && <p role="status">詳細・添付ファイルを読み込み中…</p>}
              {detailError && <p role="alert">{detailError}</p>}

              <div>
                <strong>日付：</strong>
                {selectedSchedule.workDate}
              </div>

              <div>
                <strong>元請：</strong>
                {selectedSchedule.assignment.contractor_name || "-"}
              </div>

              <div>
                <strong>担当者：</strong>
                {selectedSchedule.assignment.manager_name || "-"}
              </div>

              <div>
  <strong>連絡先：</strong>
  {selectedSchedule.assignment.contact_phone ? (
    <a
      href={`tel:${selectedSchedule.assignment.contact_phone.replace(/[^\d+]/g, "")}`}
      style={{
        color: "#2563eb",
        textDecoration: "underline",
        fontWeight: 700,
      }}
    >
      {selectedSchedule.assignment.contact_phone}
    </a>
  ) : (
    "-"
  )}
</div>

              <div>
                <strong>住所：</strong>
                {selectedSchedule.assignment.address ? (
                  <a
                    href={
                      selectedSchedule.assignment.address.startsWith("http")
                        ? selectedSchedule.assignment.address
                        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                            selectedSchedule.assignment.address
                          )}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      color: "#2563eb",
                      textDecoration: "underline",
                      fontWeight: 700,
                    }}
                  >
                    {selectedSchedule.assignment.address}
                  </a>
                ) : (
                  "-"
                )}
              </div>

              <div>
                <strong>集合：</strong>
                {selectedSchedule.assignment.meeting_time || "-"}
              </div>

              <div>
  <strong>現場詳細：</strong>
  <div
    style={{
      marginTop: 6,
      whiteSpace: "pre-wrap",
      lineHeight: 1.6,
      backgroundColor: "#f8fafc",
      border: "1px solid #e5e7eb",
      borderRadius: 10,
      padding: 10,
      fontSize: 14,
    }}
  >
    {selectedDailyInfo?.detail || "-"}
  </div>
</div>

<div>
  <strong>添付ファイル：</strong>

  {selectedFiles.length > 0 ? (
    <div
      style={{
        marginTop: 8,
        display: "grid",
        gap: 8,
      }}
    >
      {selectedFiles.map((file) => (
        <a
          key={file.id}
          href="#"
          onClick={(event) => {
            event.preventDefault();
            void openAssignmentFile(file.file_path);
          }}
          target="_blank"
          rel="noreferrer"
          style={{
            display: "block",
            padding: "10px 12px",
            borderRadius: 10,
            backgroundColor: "#f8fafc",
            border: "1px solid #e5e7eb",
            color: "#2563eb",
            textDecoration: "underline",
            fontWeight: 700,
            wordBreak: "break-word",
          }}
        >
          {file.file_name}
        </a>
      ))}
    </div>
  ) : (
    <div style={{ marginTop: 6 }}>-</div>
  )}
</div>

              <div>
                <strong>工事区分：</strong>
                {selectedSchedule.assignment.construction_type || "-"}
              </div>

              <div>
                <strong>工期：</strong>
                {selectedSchedule.assignment.start_date || "-"}
                {" ～ "}
                {selectedSchedule.assignment.end_date || "-"}
              </div>

              <div>
                <strong>昼夜：</strong>
                {selectedSchedule.assignment.shift_type === "night" ? "夜勤" : "日勤"}
              </div>

              {selectedMembers.length > 0 && (
                <div>
                  <strong>メンバー：</strong>
                  <div
                    style={{
                      marginTop: 8,
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 6,
                    }}
                  >
                    {selectedMembers.map((member) => (
                      <div
                        key={member.id}
                        style={{
                          padding: "6px 10px",
                          borderRadius: 999,
                          backgroundColor: "#f3f4f6",
                          fontSize: 12,
                          fontWeight: 700,
                        }}
                      >
                        {member.employee_name}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                onClick={() => setSelectedSchedule(null)}
                style={{
                  marginTop: 10,
                  padding: 12,
                  border: "none",
                  borderRadius: 8,
                  backgroundColor: "#111",
                  color: "#fff",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                閉じる
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}