import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import {
  BloodGroupPill,
  RequestStatusBadge,
  UrgencyBadge,
} from '../../components/StatusBadges'
import { calculateUrgency, formatDateTime } from '../../lib/urgency'
import { useApp } from '../../services/appContext'

export function IncomingRequestsPage() {
  const { state } = useApp()
  const bbId = state.currentUser?.organizationId || 'bb-1'

  const rows = state.requests
    .filter(
      (r) =>
        r.inquiries.some(
          (i) => i.targetType === 'blood_bank' && i.targetId === bbId
        ) || r.status === 'Searching'
    )
    .sort(
      (a, b) =>
        calculateUrgency(a.requiredBy).priorityOrder -
        calculateUrgency(b.requiredBy).priorityOrder
    )

  return (
    <div>
      <PageHeader
        title="Incoming Blood Requests"
        description="Emergency requests (0–6h) are automatically prioritized at the top."
      />

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Reference</th>
                <th className="px-5 py-3">Hospital</th>
                <th className="px-5 py-3">Requirement</th>
                <th className="px-5 py-3">Auto Urgency</th>
                <th className="px-5 py-3">Required By</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((req) => (
                <tr key={req.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-heading font-bold text-[#172b4d]">
                    {req.referenceCode}
                  </td>
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-[#172b4d]">{req.hospitalName}</p>
                    <p className="text-xs text-slate-500">{req.location.city}</p>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <BloodGroupPill group={req.bloodGroup} />
                      <span className="text-xs text-slate-700">
                        {req.component} · <strong>{req.unitsRequired}u</strong>
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <UrgencyBadge requiredBy={req.requiredBy} />
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-600">
                    {formatDateTime(req.requiredBy)}
                  </td>
                  <td className="px-5 py-3.5">
                    <RequestStatusBadge status={req.status} />
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <Link
                      to={`/blood-bank/requests/${req.id}`}
                      className="rounded-lg bg-[#c62828] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#a81d25]"
                    >
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
