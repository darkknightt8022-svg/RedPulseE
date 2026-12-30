import { PageHeader } from '../../components/PageHeader'
import { useApp } from '../../services/appContext'
import { BLOOD_GROUPS, BLOOD_COMPONENTS, BloodBankCategory } from '../../types'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { InventoryFormPage } from '../blood-bank/InventoryFormPage'

export function BloodBankDashboard() {
  const { state, refreshWorkspace, currentUser, isSupabaseConfigured, supabase } = useApp()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const requestedRole = params.get('role')

  // Role override if signed in with a different role
  if (state.currentUser?.role !== 'blood_bank' && requestedRole) {
    navigate(`/${requestedRole}/dashboard`, { replace: true })
  }

  const bloodBank = state.bloodBanks.find(
    (bb) => bb.id === state.currentUser?.organizationId
  ) || state.bloodBanks[0]

  const [bloodGroup, setBloodGroup] = useState<BloodGroup>(bloodBank?.preferredBloodGroup ?? 'O-')
  const [error, setError] = useState<string | null>(null)
  const [inventory, setInventory] = useState<any[]>([])
  const [unitsAvailableFilter, setUnitsAvailableFilter] = useState<'all' | 'low' | 'positive' | 'reserved' | 'expired'>('all')
  const [expiryFilter, setExpiryFilter] = useState<'all' | 'expired' | 'valid'>('all')
  const [bloodGroupFilter, setBloodGroupFilter] = useState<'all' | BloodGroup>('all')
  const [componentFilter, setComponentFilter] = useState<'all' | BloodComponent>('all')
  const [searchMode, setSearchMode] = useState<'none' | 'level1' | 'level2'>('none')
  const [searchResult, setSearchResult] = useState<any[]>([])
  const [loadingSearch, setLoadingSearch] = useState(false)
  const [isSupConfigured, setIsSupConfigured] = useState(isSupabaseConfigured)

  useEffect(() => {
    if (isSupConfigured && state.currentUser?.id) {
      refreshWorkspace().catch(() => {})
    }
  }, [isSupConfigured, refreshWorkspace, state.currentUser?.id])

  // Fetch inventory
  useEffect(() => {
    if (!isSupConfigured || !state.currentUser?.id) return

    const fetchInventory = async () => {
      const client = supabase
      let query = client.from('blood_inventory').select('*').order('expiry_date', { ascending: true })

      if (bloodGroupFilter !== 'all') {
        query = query.eq('blood_group', bloodGroupFilter)
      }

      const { data, error } = await query
      if (error) {
        setError(error.message)
      } else {
        setInventory(data ?? [])
      }
    }

    fetchInventory()
  }, [isSupConfigured, bloodGroupFilter, supabase, state.currentUser?.id])

  // Level 1 search
  const handleSearchLevel1 = async () => {
    if (!isSupConfigured || !state.currentUser?.id) return

    setLoadingSearch(true)
    setError(null)
    setSearchResult([])

    try {
      const requestId = state.currentUser.organizationId!
      const matches = await state.findLevel1Matches(requestId, 100)
      setSearchResult(matches ?? [])
      setSearchMode('level1')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Level 1 search failed.')
    } finally {
      setLoadingSearch(false)
    }
  }

  // Level 2 search
  const handleSearchLevel2 = async () => {
    if (!isSupConfigured || !state.currentUser?.id) return

    setLoadingSearch(true)
    setError(null)
    setSearchResult([])

    try {
      const requestId = state.currentUser.organizationId!
      const matches = await state.findLevel2Matches(requestId, 150)
      setSearchResult(matches ?? [])
      setSearchMode('level2')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Level 2 search failed.')
    } finally {
      setLoadingSearch(false)
    }
  }

  // Send inquiry to blood bank
  const handleSendInquiry = async (requestId: string) => {
    if (!isSupConfigured || !state.currentUser?.id) return

    const hasActive = state.requests.some(
      (r) => r.id === requestId && r.inquiries?.some((i) => i.status === 'Pending')
    )
    if (hasActive) return setError('You already have a pending inquiry to this request.')

    const req = state.requests.find((r) => r.id === requestId)
    if (!req) return setError('Request not found.')

    state.sendInquiry(requestId, 'blood_bank', req.hospitalName, 1)
    setSearchMode(null)
    setSearchResult([])
  }

  const toggleUnitStatus = (item: any, status: string) => {
    setInventory(prev => prev.map(i => i.id === item.id ? { ...i, status } : i))
  }

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Blood Bank Dashboard"
        description="Manage inventory, incoming requests, and donor appointments."
      />

      {/* Quick Stats */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 mb-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="font-heading text-sm font-bold text-[#172b4d]">Total Batches</p>
          <p className="font-heading text-3xl font-bold text-[#c62828]">{inventory.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="font-heading text-sm font-bold text-[#172b4d]">Available Units</p>
          <p className="font-heading text-3xl font-bold text-[#172b4d]">
            {inventory.filter((i: any) => i.status !== 'quarantined' && i.status !== 'discarded' && i.available_units > 0).reduce((sum: number, i: any) => sum + i.available_units, 0)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="font-heading text-sm font-bold text-[#172b4d]">Expired Batches</p>
          <p className="font-heading text-3xl font-bold text-[#a81d28]">
            {inventory.filter((i: any) => new Date(i.expiry_date) < new Date()).length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="font-heading text-sm font-bold text-[#172b4d]">Incoming Requests</p>
          <p className="font-heading text-3xl font-bold text-[#172b4d]">
            {inventory.reduce((sum: number, i: any) => sum + (i.requests?.length ?? 0), 0)}
          </p>
        </div>
      </div>

      {/* Inventory Summary Table */}
      {inventory.length > 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 mb-6">
          <h3 className="font-heading text-base font-bold text-[#172b4d] mb-4">
            Inventory Summary
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Blood Group</th>
                  <th className="px-4 py-3">Component</th>
                  <th className="px-4 py-3">Total Units</th>
                  <th className="px-4 py-3">Available</th>
                  <th className="px-4 py-3">Reserved</th>
                  <th className="px-4 py-3">Expiry Date</th>
                  <th className="px-4 py-3">Batch #</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {inventory.map((item: any, idx: number) => {
                  const totalUnits = item.total_units ?? item.unitsAvailable + item.unitsReserved
                  const statusColor = {
                    available: 'text-emerald-600 bg-emerald-50/50',
                    low_stock: 'text-amber-600 bg-amber-50/50',
                    reserved: 'text-slate-600 bg-slate-100/50',
                    expired: 'text-red-600 bg-red-50/50',
                    quarantined: 'text-gray-600 bg-gray-50/50',
                    discarded: 'text-gray-400 bg-gray-200/50',
                  }[item.status] || 'text-slate-500 bg-slate-100/50'

                  return (
                    <tr key={item.id} className="border-b border-slate-200 hover:bg-white/5 transition-colors">
                      <td className="px-4 py-3">{item.blood_group}</td>
                      <td className="px-4 py-3">{item.component}</td>
                      <td className="px-4 py-3">{totalUnits}</td>
                      <td className="px-4 py-3">
                        <span className={statusColor}>
                          {item.available_units}
                        </span>
                      </td>
                      <td className="px-4 py-3">{item.unitsReserved}</td>
                      <td className="px-4 py-3">{item.expiry_date.slice(0, 10)}</td>
                      <td className="px-4 py-3">{item.batch_number || 'N/A'}</td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => toggleUnitStatus(item, 'available')}
                          className={`inline-flex rounded border ${statusColor} px-2 py-1 text-[10px] font-semibold transition-colors cursor-pointer`}
                        >
                          {item.status}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : <p className="text-sm text-slate-500">No inventory batches found. Add your first batch using the form below.</p>}

      {/* Add Inventory Form */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 mb-6">
        <h3 className="font-heading text-base font-bold text-[#172b4d] mb-4">
          Add New Inventory Batch
        </h3>
        <InventoryFormPage />
      </div>

      {/* Level 1 Search Results */}
      {searchMode === 'level1' && searchResult.length > 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 mb-6">
          <h3 className="font-heading text-base font-bold text-[#172b4d] mb-4">
            Verified Blood Bank Matches (Level 1)
          </h3>
          <div className="divide-y divide-slate-100">
            {searchResult.map((bank: any) => {
              const availableUnits = bank.available_units ?? 0
              const isAvailable = availableUnits > 0
              return (
                <div key={bank.blood_bank_id} className="p-4 sm:p-5 border-b border-slate-200 hover:bg-white/5 transition-colors">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="font-heading text-sm font-bold text-[#172b4d]">
                        {bank.blood_bank_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {bank.city}, {bank.state} — {bank.distance_km?.toFixed(1)} km
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={isAvailable ? 'text-emerald-600 bg-emerald-50/50' : 'text-amber-600 bg-amber-50/50'}>
                        {isAvailable ? 'Available' : 'Low Stock'}
                      </span>
                      <span className="text-xs text-slate-500">
                        {bank.available_units ?? 0} units
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => handleSendInquiry(bank.id)}
                    className="mt-2 rounded bg-[#c62828] px-3 py-1 text-[10px] font-semibold text-white hover:bg-[#a81d25] cursor-pointer transition-colors"
                  >
                    Send Inquiry
                  </button>
                </div>
              )
            })}
            {searchResult.length === 0 && <p className="text-xs text-slate-500">No verified blood banks found with matching stock within 100 km.</p>}
          </div>
        </div>
      ) : searchMode === 'level1' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 mb-6">
          <p className="text-sm text-slate-500">No verified blood bank matches found. Would you like to search Level 2 instead?</p>
        </div>
      )

      {/* Level 2 Search Results */}
      {searchMode === 'level2' ? searchResult.length > 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 mb-6">
          <h3 className="font-heading text-base font-bold text-[#172b4d] mb-4">
            Level 2 Coordination Matches
          </h3>
          <div className="divide-y divide-slate-100">
            {searchResult.map((hosp: any) => {
              return (
                <div key={hosp.hospital_id} className="p-4 sm:p-5 border-b border-slate-200 hover:bg-white/5 transition-colors">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="font-heading text-sm font-bold text-[#172b4d]">
                        {hosp.institution_name || 'Verified Hospital'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {hosp.city}, {hosp.state}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex rounded border border-slate-300 bg-slate-100 text-slate-500 text-[10px] font-normal px-2 py-0.5">
                        No automatic stock transfer (Level 2 coordination required)
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => handleSendInquiry(hosp.id)}
                    className="mt-2 rounded bg-[#172b4d] px-3 py-1 text-[10px] font-semibold text-white hover:bg-slate-800 cursor-pointer transition-colors"
                  >
                    Send Coordination Request
                  </button>
                </div>
              )
            })}
            {searchResult.length === 0 && <p className="text-xs text-slate-500">No verified hospitals or authorized storage units found within 150 km.</p>}
          </div>
        </div>
      ) : searchMode === 'level1' ? searchResult.length > 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 mb-6">
          <h3 className="font-heading text-base font-bold text-[#172b4d] mb-4">
            Verified Blood Bank Matches (Level 1)
          </h3>
          <div className="divide-y divide-slate-100">
            {searchResult.map((bank: any) => {
              const availableUnits = bank.available_units ?? 0
              const isAvailable = availableUnits > 0
              return (
                <div key={bank.blood_bank_id} className="p-4 sm:p-5 border-b border-slate-200 hover:bg-white/5 transition-colors">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="font-heading text-sm font-bold text-[#172b4d]">
                        {bank.blood_bank_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {bank.city}, {bank.state} — {bank.distance_km?.toFixed(1)} km
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={isAvailable ? 'text-emerald-600 bg-emerald-50/50' : 'text-amber-600 bg-amber-50/50'}>
                        {isAvailable ? 'Available' : 'Low Stock'}
                      </span>
                      <span className="text-xs text-slate-500">
                        {bank.available_units ?? 0} units
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => handleSendInquiry(bank.id)}
                    className="mt-2 rounded bg-[#c62828] px-3 py-1 text-[10px] font-semibold text-white hover:bg-[#a81d25] cursor-pointer transition-colors"
                  >
                    Send Inquiry
                  </button>
                </div>
              )
            })}
            {searchResult.length === 0 && <p className="text-xs text-slate-500">No verified blood banks found with matching stock within 100 km.</p>}
          </div>
        </div>
      ) : searchMode === 'level1' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 mb-6">
          <p className="text-sm text-slate-500">No verified blood bank matches found. Would you like to search Level 2 instead?</p>
        </div>
      ) : null}

      {/* Add Inventory Form */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="font-heading text-base font-bold text-[#172b4d] mb-4">
          Add New Inventory Batch
        </h3>
        <InventoryFormPage />
      </div>
    </div>
  )
}