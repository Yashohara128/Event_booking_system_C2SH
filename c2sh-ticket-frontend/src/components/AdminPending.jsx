import { useEffect, useState } from "react";

export default function AdminPending({ apiBase, adminToken }) {
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  const loadPending = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/admin/pending`, {
        headers: { "x-admin-token": adminToken },
      });
      const data = await res.json();
      setPending(Array.isArray(data) ? data : []);
    } catch {
      setMsg("Failed to load pending slips");
    }
    setLoading(false);
  };

  useEffect(() => { loadPending(); }, []);

  const approve = async (ticketNumber) => {
    const res = await fetch(`${apiBase}/api/admin/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-token": adminToken },
      body: JSON.stringify({ ticketNumber }),
    });
    if (res.ok) {
      setMsg(`Approved ${ticketNumber} ✅`);
      setPending(pending.filter(t => t.ticketNumber !== ticketNumber));
    } else setMsg("Approve failed");
  };

  const reject = async (ticketNumber) => {
    const reason = prompt("Reject reason?", "Invalid slip") || "Invalid slip";
    const res = await fetch(`${apiBase}/api/admin/reject`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-token": adminToken },
      body: JSON.stringify({ ticketNumber, reason }),
    });
    if (res.ok) {
      setMsg(`Rejected ${ticketNumber} ❌`);
      setPending(pending.filter(t => t.ticketNumber !== ticketNumber));
    } else setMsg("Reject failed");
  };

  if (loading) return <p>Loading pending slips...</p>;

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-bold">Pending Slips ({pending.length})</h2>
        <button onClick={loadPending} className="bg-gray-800 text-white px-3 py-1 rounded">Refresh</button>
      </div>
      {msg && <p className="mb-3 text-sm bg-yellow-100 p-2 rounded">{msg}</p>}
      {pending.length === 0 && <p>No pending slips. All clear! 🎉</p>}
      {pending.map(t => (
        <div key={t.ticketNumber} className="border p-4 rounded mb-4 bg-white">
          <p><b>{t.studentName}</b> - {t.studentId} - {t.faculty}</p>
          <p className="text-sm text-gray-600">Ticket: {t.ticketNumber} | Phone: {t.phoneNo} | Mail: {t.studentMail}</p>
          <p className="text-sm text-gray-600">Slip: {t.slipFileName}</p>
          {t.slipUrl && t.slipMimeType !== "application/pdf" ? (
            <img src={t.slipUrl} alt="slip" className="w-full max-w-md rounded mt-2 border" />
          ) : (
            <a href={t.slipUrl} target="_blank" rel="noreferrer" className="text-blue-600 underline">Open Slip PDF</a>
          )}
          <div className="flex gap-2 mt-3">
            <button onClick={() => approve(t.ticketNumber)} className="bg-green-600 text-white px-4 py-2 rounded">✅ Approve</button>
            <button onClick={() => reject(t.ticketNumber)} className="bg-red-600 text-white px-4 py-2 rounded">❌ Reject</button>
          </div>
        </div>
      ))}
    </div>
  );
}
