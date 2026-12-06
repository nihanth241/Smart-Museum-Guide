import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Landmark,
  CalendarClock,
  BarChart3,
  Users,
  Plus,
  Download,
  Trash2,
  Edit3,
  SmartphoneNfc,
  Printer,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const EMPTY_FORM = {
  tag_id: '',
  category: '',
  gallery: '',
  year: '',
  origin: '',
  image_urls: ['/exhibits/exh-001.svg'],
  audio_url: '',
  active: true,
  translations: {
    en: { title: '', description: '' },
    hi: { title: '', description: '' },
    ta: { title: '', description: '' },
    te: { title: '', description: '' },
  },
};

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState('exhibits'); // exhibits | slots | reports | staff

  // Exhibits state
  const [exhibits, setExhibits] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);

  // Slots & Ticket Types state
  const [slots, setSlots] = useState([]);
  const [ticketTypes, setTicketTypes] = useState([]);
  const [bulkStart, setBulkStart] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [bulkEnd, setBulkEnd] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [bulkCap, setBulkCap] = useState(40);
  const [closeDateVal, setCloseDateVal] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [newTtName, setNewTtName] = useState('');
  const [newTtPrice, setNewTtPrice] = useState(100);

  // Reports state
  const [summary, setSummary] = useState(null);
  const [sales, setSales] = useState([]);
  const [popular, setPopular] = useState([]);
  const [scansPerDay, setScansPerDay] = useState([]);
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');

  // Staff state
  const [staffList, setStaffList] = useState([]);
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');

  const loadExhibits = () => {
    api.get('/exhibits', { params: { includeInactive: 'true' } }).then((res) => {
      setExhibits(res.data.exhibits || []);
    });
  };

  const loadSlotsAndTypes = () => {
    api.get('/slots').then((res) => setSlots(res.data.slots || []));
    api
      .get('/ticket-types', { params: { includeInactive: 'true' } })
      .then((res) => setTicketTypes(res.data.ticketTypes || []));
  };

  const loadReports = () => {
    const params = {};
    if (reportFrom) params.from = reportFrom;
    if (reportTo) params.to = reportTo;
    api.get('/reports/summary', { params }).then((res) => setSummary(res.data.summary));
    api.get('/reports/sales', { params }).then((res) => setSales(res.data.sales || []));
    api
      .get('/reports/popular-exhibits', { params })
      .then((res) => setPopular(res.data.exhibits || []));
    api
      .get('/reports/visitors', { params })
      .then((res) => setScansPerDay(res.data.scansPerDay || []));
  };

  const loadStaff = () => {
    api.get('/staff').then((res) => setStaffList(res.data.staff || []));
  };

  useEffect(() => {
    if (!user || user.role !== 'ADMIN') return;
    if (tab === 'exhibits') loadExhibits();
    if (tab === 'slots') loadSlotsAndTypes();
    if (tab === 'reports') loadReports();
    if (tab === 'staff') loadStaff();
  }, [user, tab]);

  if (!user || user.role !== 'ADMIN') {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <ShieldAlert className="w-12 h-12 text-brass mx-auto mb-3" />
        <h1 className="font-display text-3xl font-bold mb-2">Admin Access Required</h1>
        <p className="text-sm text-ink/70 dark:text-slate-300 mb-6">
          Sign in with an Administrator account to manage exhibits, slots, and reports.
        </p>
        <Link
          to="/profile"
          className="inline-flex px-6 py-2.5 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink font-semibold text-sm"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const handleFileUpload = async (e, type) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await api.post('/exhibits/upload', fd);
      if (type === 'image') {
        setForm((prev) => ({ ...prev, image_urls: [res.data.url] }));
      } else {
        setForm((prev) => ({ ...prev, audio_url: res.data.url }));
      }
      showToast('File uploaded', 'success');
    } catch (err) {
      showToast(err.response?.data?.error || 'Upload failed', 'error');
    }
  };

  const handleSaveExhibit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        translations: {
          en: form.translations.en,
          ...(form.translations.hi.title ? { hi: form.translations.hi } : {}),
          ...(form.translations.ta.title ? { ta: form.translations.ta } : {}),
          ...(form.translations.te.title ? { te: form.translations.te } : {}),
        },
      };
      if (editingId) {
        await api.put(`/exhibits/${editingId}`, payload);
        showToast('Exhibit updated', 'success');
      } else {
        await api.post('/exhibits', payload);
        showToast('Exhibit created', 'success');
      }
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      loadExhibits();
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not save exhibit', 'error');
    }
  };

  const handleDeleteExhibit = async (id) => {
    try {
      await api.delete(`/exhibits/${id}`);
      showToast('Exhibit deleted', 'info');
      loadExhibits();
    } catch {
      showToast('Delete failed', 'error');
    }
  };

  const handleWriteNfc = async (tagId) => {
    if (!('NDEFReader' in window)) {
      showToast('Web NFC writing requires Android Chrome.', 'info');
      return;
    }
    try {
      const ndef = new window.NDEFReader();
      const url = `${window.location.origin}/e/${tagId}?source=NFC`;
      await ndef.write({ records: [{ recordType: 'url', data: url }] });
      showToast(`Wrote ${tagId} to NFC tag!`, 'success');
    } catch {
      showToast('NFC write failed or cancelled', 'error');
    }
  };

  const handleBulkCreateSlots = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/slots/bulk', {
        startDate: bulkStart,
        endDate: bulkEnd,
        capacity: Number(bulkCap),
        windows: [
          { start_time: '09:30', end_time: '11:30' },
          { start_time: '11:30', end_time: '13:30' },
          { start_time: '14:00', end_time: '16:00' },
          { start_time: '16:00', end_time: '18:00' },
        ],
      });
      showToast(`Created ${res.data.created} new slot(s)`, 'success');
      loadSlotsAndTypes();
    } catch (err) {
      showToast(err.response?.data?.error || 'Bulk slot creation failed', 'error');
    }
  };

  const handleCloseDate = async (closed) => {
    try {
      const res = await api.post('/slots/close-date', { date: closeDateVal, closed });
      showToast(`Updated ${res.data.updated} slot(s) for ${closeDateVal}`, 'info');
      loadSlotsAndTypes();
    } catch {
      showToast('Failed to update date', 'error');
    }
  };

  const handleCreateTicketType = async (e) => {
    e.preventDefault();
    try {
      await api.post('/ticket-types', {
        name: newTtName,
        price: Number(newTtPrice),
      });
      setNewTtName('');
      showToast('Ticket type added', 'success');
      loadSlotsAndTypes();
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not add ticket type', 'error');
    }
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    try {
      await api.post('/staff', {
        name: staffName,
        email: staffEmail,
        password: staffPassword,
        role: 'STAFF',
      });
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('');
      showToast('Gate staff account created', 'success');
      loadStaff();
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not create staff', 'error');
    }
  };

  const toggleStaffActive = async (s) => {
    try {
      await api.patch(`/staff/${s.id}`, { active: !s.active });
      loadStaff();
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not update staff status', 'error');
    }
  };

  const sidebarItems = [
    { id: 'exhibits', label: 'Exhibits & Tags', icon: Landmark },
    { id: 'slots', label: 'Slots & Pricing', icon: CalendarClock },
    { id: 'reports', label: 'Reports & Charts', icon: BarChart3 },
    { id: 'staff', label: 'Gate Staff', icon: Users },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 flex flex-col lg:flex-row gap-6">
      {/* Sidebar */}
      <aside className="lg:w-60 shrink-0">
        <div className="p-3 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 flex lg:flex-col gap-1 overflow-x-auto">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-ink text-cream dark:bg-brass dark:text-ink'
                    : 'hover:bg-parchment dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Panel */}
      <div className="flex-1 min-w-0">
        {tab === 'exhibits' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <h1 className="font-display text-3xl font-bold">Exhibits & QR/NFC Tags</h1>
              <div className="flex gap-2">
                <Link
                  to="/qr-sheet"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border-warm dark:border-slate-700 text-sm font-semibold"
                >
                  <Printer className="w-4 h-4" />
                  Print Sheet
                </Link>
                <button
                  onClick={() => {
                    setEditingId(null);
                    setForm(EMPTY_FORM);
                    setShowForm((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink text-sm font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  Add Exhibit
                </button>
              </div>
            </div>

            {showForm && (
              <form
                onSubmit={handleSaveExhibit}
                className="p-6 rounded-2xl bg-white dark:bg-[#151D30] border border-brass/50 mb-6 space-y-4"
              >
                <h2 className="font-display text-xl font-bold">
                  {editingId ? 'Edit Exhibit' : 'New Exhibit'}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    required
                    placeholder="Tag ID (e.g. EXH-013)"
                    value={form.tag_id}
                    onChange={(e) => setForm({ ...form, tag_id: e.target.value })}
                    className="px-3.5 py-2 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm font-mono uppercase"
                  />
                  <input
                    required
                    placeholder="Category (e.g. Sculpture)"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="px-3.5 py-2 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
                  />
                  <input
                    required
                    placeholder="Gallery (e.g. Main Hall)"
                    value={form.gallery}
                    onChange={(e) => setForm({ ...form, gallery: e.target.value })}
                    className="px-3.5 py-2 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
                  />
                  <input
                    required
                    placeholder="Year / Era"
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: e.target.value })}
                    className="px-3.5 py-2 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
                  />
                  <input
                    required
                    placeholder="Origin"
                    value={form.origin}
                    onChange={(e) => setForm({ ...form, origin: e.target.value })}
                    className="px-3.5 py-2 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
                  />
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border-warm dark:border-slate-700 text-xs font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Image
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, 'image')}
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border-warm dark:border-slate-700 text-xs font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Audio
                      <input
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, 'audio')}
                      />
                    </label>
                  </div>
                </div>

                {['en', 'hi', 'ta', 'te'].map((lang) => (
                  <div key={lang} className="p-3 rounded-xl bg-cream/60 dark:bg-slate-900/60 space-y-2">
                    <div className="text-xs font-bold uppercase text-brass">
                      Language: {lang.toUpperCase()} {lang === 'en' ? '(Required)' : '(Optional)'}
                    </div>
                    <input
                      required={lang === 'en'}
                      placeholder={`Title (${lang})`}
                      value={form.translations[lang]?.title || ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          translations: {
                            ...form.translations,
                            [lang]: { ...form.translations[lang], title: e.target.value },
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
                    />
                    <textarea
                      required={lang === 'en'}
                      rows={2}
                      placeholder={`Description (${lang})`}
                      value={form.translations[lang]?.description || ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          translations: {
                            ...form.translations,
                            [lang]: { ...form.translations[lang], description: e.target.value },
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
                    />
                  </div>
                ))}

                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink font-semibold text-sm"
                  >
                    Save Exhibit
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="px-4 py-2.5 rounded-xl border border-border-warm dark:border-slate-700 text-sm"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {exhibits.map((ex) => (
                <div
                  key={ex.id}
                  className="p-4 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={ex.image_urls?.[0] || '/exhibits/exh-001.svg'}
                      alt=""
                      className="w-14 h-14 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-bold text-brass-dark dark:text-brass">
                        {ex.tag_id}
                      </span>
                      <h3 className="font-display text-lg font-bold truncate">{ex.title}</h3>
                      <p className="text-xs text-ink/60 dark:text-slate-400">
                        {ex.category} • {ex.gallery}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`/api/exhibits/${ex.id}/qr?format=png`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-parchment dark:bg-slate-800 text-xs font-semibold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      QR PNG
                    </a>
                    <a
                      href={`/api/exhibits/${ex.id}/qr?format=svg`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-parchment dark:bg-slate-800 text-xs font-semibold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      SVG
                    </a>
                    <button
                      onClick={() => handleWriteNfc(ex.tag_id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brass text-brass-dark dark:text-brass text-xs font-semibold"
                    >
                      <SmartphoneNfc className="w-3.5 h-3.5" />
                      Write NFC
                    </button>
                    <button
                      onClick={() => {
                        setEditingId(ex.id);
                        setForm({
                          tag_id: ex.tag_id,
                          category: ex.category,
                          gallery: ex.gallery,
                          year: ex.year,
                          origin: ex.origin,
                          image_urls: ex.image_urls || [],
                          audio_url: ex.audio_url || '',
                          active: ex.active,
                          translations: {
                            en: ex.translations?.en || { title: ex.title, description: ex.description },
                            hi: ex.translations?.hi || { title: '', description: '' },
                            ta: ex.translations?.ta || { title: '', description: '' },
                            te: ex.translations?.te || { title: '', description: '' },
                          },
                        });
                        setShowForm(true);
                      }}
                      aria-label="Edit exhibit"
                      className="p-2 rounded-lg hover:bg-parchment dark:hover:bg-slate-800"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteExhibit(ex.id)}
                      aria-label="Delete exhibit"
                      className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'slots' && (
          <div className="space-y-6">
            <h1 className="font-display text-3xl font-bold">Ticket Slots & Pricing</h1>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <form
                onSubmit={handleBulkCreateSlots}
                className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 space-y-3"
              >
                <h2 className="font-display text-xl font-bold">Bulk Generate Slots</h2>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold">Start Date</label>
                    <input
                      type="date"
                      value={bulkStart}
                      onChange={(e) => setBulkStart(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold">End Date</label>
                    <input
                      type="date"
                      value={bulkEnd}
                      onChange={(e) => setBulkEnd(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold">Capacity per Slot</label>
                  <input
                    type="number"
                    min={1}
                    value={bulkCap}
                    onChange={(e) => setBulkCap(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink text-sm font-semibold"
                >
                  Generate 4 Daily Slots
                </button>
              </form>

              <div className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 space-y-3">
                <h2 className="font-display text-xl font-bold">Close / Reopen a Date</h2>
                <input
                  type="date"
                  value={closeDateVal}
                  onChange={(e) => setCloseDateVal(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => handleCloseDate(true)}
                    className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold"
                  >
                    Close Date
                  </button>
                  <button
                    onClick={() => handleCloseDate(false)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
                  >
                    Reopen Date
                  </button>
                </div>
              </div>
            </div>

            {/* Ticket Types */}
            <div className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800">
              <h2 className="font-display text-xl font-bold mb-4">Ticket Types & Prices</h2>
              <form onSubmit={handleCreateTicketType} className="flex flex-wrap gap-2 mb-4">
                <input
                  required
                  placeholder="Ticket Name (e.g. Student)"
                  value={newTtName}
                  onChange={(e) => setNewTtName(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
                />
                <input
                  required
                  type="number"
                  min={0}
                  placeholder="Price (INR)"
                  value={newTtPrice}
                  onChange={(e) => setNewTtPrice(e.target.value)}
                  className="w-32 px-3 py-2 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink text-sm font-semibold"
                >
                  Add Type
                </button>
              </form>

              <div className="divide-y divide-border-warm dark:divide-slate-800">
                {ticketTypes.map((tt) => (
                  <div key={tt.id} className="py-2.5 flex items-center justify-between text-sm">
                    <span className="font-semibold">{tt.name}</span>
                    <span className="font-bold text-brass-dark dark:text-brass">₹{tt.price}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Upcoming Slots Table */}
            <div className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 overflow-x-auto">
              <h2 className="font-display text-xl font-bold mb-3">Upcoming Slots</h2>
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-border-warm dark:border-slate-800 text-xs uppercase text-ink/60 dark:text-slate-400">
                    <th className="py-2">Date</th>
                    <th className="py-2">Window</th>
                    <th className="py-2">Booked / Cap</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-warm dark:divide-slate-800">
                  {slots.slice(0, 20).map((s) => (
                    <tr key={s.id}>
                      <td className="py-2 font-mono">{s.date}</td>
                      <td className="py-2">
                        {s.start_time}–{s.end_time}
                      </td>
                      <td className="py-2">
                        {s.booked} / {s.capacity}
                      </td>
                      <td className="py-2">{s.is_closed ? 'CLOSED' : s.availability}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'reports' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="font-display text-3xl font-bold">Museum Reports</h1>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={reportFrom}
                  onChange={(e) => setReportFrom(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-700 text-xs"
                />
                <input
                  type="date"
                  value={reportTo}
                  onChange={(e) => setReportTo(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-700 text-xs"
                />
                <button
                  onClick={loadReports}
                  className="px-3 py-1.5 rounded-lg bg-ink text-cream dark:bg-brass dark:text-ink text-xs font-semibold"
                >
                  Apply
                </button>
                <a
                  href={`/api/reports/export?from=${reportFrom}&to=${reportTo}`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brass text-brass-dark dark:text-brass text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </a>
              </div>
            </div>

            {summary && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800">
                  <div className="text-xs text-ink/60 dark:text-slate-400">Total Revenue</div>
                  <div className="font-display text-2xl font-bold text-brass-dark dark:text-brass">
                    ₹{summary.totalRevenue.toFixed(0)}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800">
                  <div className="text-xs text-ink/60 dark:text-slate-400">Ticketed Visitors</div>
                  <div className="font-display text-2xl font-bold">{summary.totalVisitors}</div>
                </div>
                <div className="p-4 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800">
                  <div className="text-xs text-ink/60 dark:text-slate-400">Exhibit Scans</div>
                  <div className="font-display text-2xl font-bold">{summary.totalScans}</div>
                </div>
                <div className="p-4 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800">
                  <div className="text-xs text-ink/60 dark:text-slate-400">Slot Occupancy</div>
                  <div className="font-display text-2xl font-bold">{summary.occupancyRate}%</div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800">
                <h2 className="font-display text-xl font-bold mb-4">Daily Ticket Revenue (₹)</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={sales}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Area type="monotone" dataKey="revenue" stroke="#B68D40" fill="#B68D40" fillOpacity={0.25} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800">
                <h2 className="font-display text-xl font-bold mb-4">Exhibit Scans per Day</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={scansPerDay}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="scans" fill="#141B2D" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800">
              <h2 className="font-display text-xl font-bold mb-4">Most Popular Exhibits</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={popular.slice(0, 8)}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="tag_id" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="scans" fill="#B68D40" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {tab === 'staff' && (
          <div className="space-y-6">
            <h1 className="font-display text-3xl font-bold">Gate Staff Management</h1>
            <form
              onSubmit={handleCreateStaff}
              className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 flex flex-wrap gap-3"
            >
              <input
                required
                placeholder="Staff Name"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
              />
              <input
                required
                type="email"
                placeholder="Email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
              />
              <input
                required
                type="password"
                minLength={6}
                placeholder="Password"
                value={staffPassword}
                onChange={(e) => setStaffPassword(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
              />
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink text-sm font-semibold"
              >
                Create Staff
              </button>
            </form>

            <div className="space-y-2">
              {staffList.map((s) => (
                <div
                  key={s.id}
                  className="p-4 rounded-xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 flex items-center justify-between"
                >
                  <div>
                    <div className="font-semibold">
                      {s.name}{' '}
                      <span className="text-xs font-mono text-brass-dark dark:text-brass">
                        ({s.role})
                      </span>
                    </div>
                    <div className="text-xs text-ink/60 dark:text-slate-400">{s.email}</div>
                  </div>
                  <button
                    onClick={() => toggleStaffActive(s)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                      s.active
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                    }`}
                  >
                    {s.active ? 'Active (Click to Disable)' : 'Disabled (Click to Enable)'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
