import { Check, CheckCircle2, X } from 'lucide-react'
import { PageHeader } from '../../components/PageHeader'
import { BloodGroupPill } from '../../components/StatusBadges'
import { useApp } from '../../services/appContext'

export function BloodBankAppointmentsPage() {
  const { state, updateAppointmentStatus } = useApp()
  const bbId = state.currentUser?.organizationId || 'bb-1'
  const items = state.appointments.filter((a) => a.bloodBankId === bbId)

  return (
    <div>
      <PageHeader
        title="Donor Applications & Appointments"
        description="Confirm, complete, or cancel scheduled voluntary donor appointments."
      />

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Donor</th>
                <th className="px-5 py-3">Component</th>
                <th className="px-5 py-3">Date &amp; Slot</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                    No appointments scheduled for this blood bank.
                  </td>
                </tr>
              ) : (
                items.map((apt) => (
                  <tr key={apt.id}>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <BloodGroupPill group={apt.donorBloodGroup} />
                        <span className="font-semibold text-[#172b4d]">
                          {apt.donorName}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">{apt.component}</td>
                    <td className="px-5 py-3.5 text-xs text-slate-700">
                      {apt.date} · {apt.timeSlot}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-[#172b4d]">
                        {apt.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {apt.status === 'Scheduled' && (
                          <button
                            type="button"
                            onClick={() => updateAppointmentStatus(apt.id, 'Confirmed')}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#172b4d] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                          >
                            <Check className="h-3 w-3" />
                            Confirm
                          </button>
                        )}
                        {['Scheduled', 'Confirmed'].includes(apt.status) && (
                          <>
                            <button
                              type="button"
                              onClick={() => updateAppointmentStatus(apt.id, 'Completed')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Complete
                            </button>
                            <button
                              type="button"
                              onClick={() => updateAppointmentStatus(apt.id, 'Cancelled')}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-[#a81d25] cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                              Cancel
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
