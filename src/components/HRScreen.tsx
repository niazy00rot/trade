import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { Advance, AttendanceRecord, Employee, SalaryPayment } from "../types";
import { formatDate, formatMoney } from "../lib/units";

const STATUS_LABEL: Record<string, string> = {
  present: "حاضر",
  absent: "غائب",
  leave: "إجازة",
};

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function HRScreen() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selected, setSelected] = useState<Employee | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [advances, setAdvances] = useState<Advance[]>([]);
  const [salaryPayments, setSalaryPayments] = useState<SalaryPayment[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newJob, setNewJob] = useState("");
  const [newSalary, setNewSalary] = useState("");

  const [attDate, setAttDate] = useState(todayStr());
  const [attStatus, setAttStatus] = useState<"present" | "absent" | "leave">("present");
  const [attIn, setAttIn] = useState("08:00");
  const [attOut, setAttOut] = useState("17:00");
  const [attMonth, setAttMonth] = useState(currentMonth());

  const [advAmount, setAdvAmount] = useState("");
  const [advNote, setAdvNote] = useState("");
  const [salAmount, setSalAmount] = useState("");
  const [salMonth, setSalMonth] = useState(currentMonth());

  async function refresh() {
    try {
      const list = await api.listEmployees();
      setEmployees(list);
      if (selected) {
        const fresh = list.find((e) => e.id === selected.id);
        if (fresh) setSelected(fresh);
      }
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر تحميل الموظفين");
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function selectEmployee(e: Employee) {
    setSelected(e);
    setError("");
    setSuccess("");
    try {
      const [a, adv, sal] = await Promise.all([
        api.listAttendance(e.id, attMonth),
        api.listAdvances(e.id),
        api.listSalaryPayments(e.id),
      ]);
      setAttendance(a);
      setAdvances(adv);
      setSalaryPayments(sal);
    } catch (err) {
      setError(typeof err === "string" ? err : "تعذر تحميل بيانات الموظف");
    }
  }

  async function addNew() {
    setError("");
    setSuccess("");
    if (!newName.trim()) {
      setError("اكتب اسم الموظف");
      return;
    }
    try {
      await api.addEmployee(
        newName.trim(),
        newPhone.trim(),
        newJob.trim(),
        Number(newSalary) || 0,
      );
      setNewName("");
      setNewPhone("");
      setNewJob("");
      setNewSalary("");
      setSuccess("تمت إضافة الموظف");
      await refresh();
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذرت إضافة الموظف");
    }
  }

  async function submitAttendance() {
    if (!selected) return;
    setError("");
    setSuccess("");
    try {
      await api.recordAttendance(
        selected.id,
        attDate,
        attStatus,
        attStatus === "present" ? attIn : "",
        attStatus === "present" ? attOut : "",
      );
      setSuccess("تم تسجيل الحضور");
      setAttendance(await api.listAttendance(selected.id, attMonth));
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر تسجيل الحضور");
    }
  }

  async function submitAdvance() {
    if (!selected) return;
    setError("");
    setSuccess("");
    const amount = Number(advAmount);
    if (!amount || amount <= 0) {
      setError("اكتب مبلغًا صحيحًا أكبر من صفر");
      return;
    }
    try {
      await api.recordAdvance(selected.id, amount, advNote.trim());
      setAdvAmount("");
      setAdvNote("");
      setSuccess(`تم تسجيل سلفة ${formatMoney(amount)} (خرجت من الخزينة)`);
      setAdvances(await api.listAdvances(selected.id));
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر تسجيل السلفة");
    }
  }

  async function submitSalary() {
    if (!selected) return;
    setError("");
    setSuccess("");
    const amount = Number(salAmount);
    if (!amount || amount <= 0) {
      setError("اكتب مبلغًا صحيحًا أكبر من صفر");
      return;
    }
    try {
      await api.recordSalaryPayment(selected.id, amount, salMonth);
      setSalAmount("");
      setSuccess(`تم صرف مرتب ${formatMoney(amount)} عن شهر ${salMonth}`);
      setSalaryPayments(await api.listSalaryPayments(selected.id));
    } catch (e) {
      setError(typeof e === "string" ? e : "تعذر صرف المرتب");
    }
  }

  const totalSalaries = employees.reduce((s, e) => s + e.salary, 0);

  return (
    <div>
      <div className="card">
        <h2>👷 شؤون العاملين</h2>
        <p>
          عدد الموظفين: <strong>{employees.length}</strong> — إجمالي المرتبات
          الشهرية: <strong>{formatMoney(totalSalaries)}</strong>
        </p>
        {employees.length === 0 ? (
          <p className="muted">لا يوجد موظفون بعد.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>الموظف</th>
                <th>التليفون</th>
                <th>الوظيفة</th>
                <th>المرتب الشهري</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {employees.map((e) => (
                <tr key={e.id}>
                  <td>{e.name}</td>
                  <td>{e.phone || "—"}</td>
                  <td>{e.job || "—"}</td>
                  <td>{formatMoney(e.salary)}</td>
                  <td>
                    <button className="small secondary" onClick={() => selectEmployee(e)}>
                      التفاصيل
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {error && <div className="error">{error}</div>}
        {success && <div className="success">{success}</div>}
      </div>

      {selected && (
        <div>
          <div className="card">
            <h2>
              {selected.name} — {selected.job || "موظف"}
            </h2>
            <h3>📅 تسجيل حضور / انصراف</h3>
            <div className="form-row">
              <div>
                <label>التاريخ</label>
                <input
                  type="date"
                  value={attDate}
                  onChange={(e) => setAttDate(e.target.value)}
                />
              </div>
              <div>
                <label>الحالة</label>
                <select
                  value={attStatus}
                  onChange={(e) =>
                    setAttStatus(e.target.value as "present" | "absent" | "leave")
                  }
                >
                  <option value="present">حاضر</option>
                  <option value="absent">غائب</option>
                  <option value="leave">إجازة</option>
                </select>
              </div>
              {attStatus === "present" && (
                <>
                  <div>
                    <label>وقت الحضور</label>
                    <input
                      type="time"
                      value={attIn}
                      onChange={(e) => setAttIn(e.target.value)}
                    />
                  </div>
                  <div>
                    <label>وقت الانصراف</label>
                    <input
                      type="time"
                      value={attOut}
                      onChange={(e) => setAttOut(e.target.value)}
                    />
                  </div>
                </>
              )}
              <div style={{ flex: 0 }}>
                <button onClick={submitAttendance}>تسجيل</button>
              </div>
            </div>
            <div className="form-row">
              <div>
                <label>عرض شهر</label>
                <input
                  type="month"
                  value={attMonth}
                  onChange={async (e) => {
                    setAttMonth(e.target.value);
                    setAttendance(
                      await api.listAttendance(selected.id, e.target.value),
                    );
                  }}
                />
              </div>
            </div>
            {attendance.length === 0 ? (
              <p className="muted">لا توجد سجلات حضور في هذا الشهر.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>التاريخ</th>
                    <th>الحالة</th>
                    <th>الحضور</th>
                    <th>الانصراف</th>
                  </tr>
                </thead>
                <tbody>
                  {attendance.map((a) => (
                    <tr key={a.id}>
                      <td>{a.date}</td>
                      <td>{STATUS_LABEL[a.status] ?? a.status}</td>
                      <td>{a.checkIn || "—"}</td>
                      <td>{a.checkOut || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="card">
            <h3>💵 سلفة</h3>
            <div className="form-row">
              <div>
                <label>مبلغ السلفة (جنيه)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={advAmount}
                  onChange={(e) => setAdvAmount(e.target.value)}
                  placeholder="مثال: 1000"
                />
              </div>
              <div>
                <label>ملاحظة (اختياري)</label>
                <input
                  value={advNote}
                  onChange={(e) => setAdvNote(e.target.value)}
                />
              </div>
              <div style={{ flex: 0 }}>
                <button onClick={submitAdvance}>تسجيل السلفة</button>
              </div>
            </div>
            {advances.length > 0 && (
              <table>
                <thead>
                  <tr>
                    <th>التاريخ</th>
                    <th>المبلغ</th>
                    <th>ملاحظة</th>
                  </tr>
                </thead>
                <tbody>
                  {advances.map((a) => (
                    <tr key={a.id}>
                      <td>{a.date}</td>
                      <td>{formatMoney(a.amount)}</td>
                      <td>{a.note || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="card">
            <h3>💰 صرف مرتب</h3>
            <div className="form-row">
              <div>
                <label>الشهر</label>
                <input
                  type="month"
                  value={salMonth}
                  onChange={(e) => setSalMonth(e.target.value)}
                />
              </div>
              <div>
                <label>المبلغ (جنيه)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={salAmount}
                  onChange={(e) => setSalAmount(e.target.value)}
                  placeholder={String(selected.salary)}
                />
              </div>
              <div style={{ flex: 0 }}>
                <button onClick={submitSalary}>صرف المرتب</button>
              </div>
            </div>
            {salaryPayments.length > 0 && (
              <table>
                <thead>
                  <tr>
                    <th>الشهر</th>
                    <th>المبلغ</th>
                    <th>التاريخ</th>
                  </tr>
                </thead>
                <tbody>
                  {salaryPayments.map((s) => (
                    <tr key={s.id}>
                      <td>{s.month}</td>
                      <td>{formatMoney(s.amount)}</td>
                      <td>{formatDate(s.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      <div className="card">
        <h2>➕ إضافة موظف جديد</h2>
        <div className="form-row">
          <div style={{ flex: 2 }}>
            <label>اسم الموظف</label>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="مثال: علي محمود"
            />
          </div>
          <div>
            <label>التليفون (اختياري)</label>
            <input
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="01xxxxxxxxx"
            />
          </div>
          <div>
            <label>الوظيفة</label>
            <input
              value={newJob}
              onChange={(e) => setNewJob(e.target.value)}
              placeholder="مثال: عامل مخزن"
            />
          </div>
          <div>
            <label>المرتب الشهري (جنيه)</label>
            <input
              type="number"
              min="0"
              step="1"
              value={newSalary}
              onChange={(e) => setNewSalary(e.target.value)}
              placeholder="6000"
            />
          </div>
          <div style={{ flex: 0 }}>
            <button onClick={addNew}>إضافة الموظف</button>
          </div>
        </div>
      </div>
    </div>
  );
}
