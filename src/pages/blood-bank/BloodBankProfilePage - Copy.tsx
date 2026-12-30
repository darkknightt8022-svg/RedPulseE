import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { LocationPicker } from '../../components/LocationPicker'
import { PageHeader } from '../../components/PageHeader'
import { VerificationBadge } from '../../components/StatusBadges'
import { useApp } from '../../services/appContext'

export function BloodBankProfilePage() {
  const { state } = useApp()
  const bb =
    state.bloodBanks.find((b) => b.id === state.currentUser?.organizationId) ||
    state.bloodBanks[0]
  const [location, setLocation] = useState(bb.location)
  const [saved, setSaved] = useState(false)

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title="Blood Bank Profile & Settings"
        description="License details, operating hours, and OpenStreetMap location."
      />

      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-heading text-lg font-bold text-[#172b4d]">{bb.name}</h2>
            <p className="text-xs text-slate-500">
              License: {bb.licenseNo} · {bb.category}
            </p>
          </div>
          <VerificationBadge status={bb.verificationStatus} />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 text-sm">
          <div>
            <p className="text-xs font-semibold text-slate-500">Contact Person</p>
            <p className="mt-0.5 font-medium text-[#172b4d]">{bb.contactPerson}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">Operating Hours</p>
            <p className="mt-0.5 font-medium text-[#172b4d]">{bb.operatingHours}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">Email</p>
            <p className="mt-0.5 font-medium text-[#172b4d]">{bb.email}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">Phone</p>
            <p className="mt-0.5 font-medium text-[#172b4d]">{bb.phone}</p>
          </div>
        </div>
      </div>

      <LocationPicker value={location} onChange={setLocation} />

      <div className="flex items-center justify-end gap-3">
        {saved && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            Location saved locally
          </span>
        )}
        <button
          type="button"
          onClick={() => {
            setSaved(true)
            setTimeout(() => setSaved(false), 3000)
          }}
          className="rounded-lg bg-[#c62828] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#a81d25] cursor-pointer"
        >
          Save Profile
        </button>
      </div>
    </div>
  )
}
