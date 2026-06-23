import { useState } from 'react'
import { Plus, Pencil, Trash2, HardDrive, X, Check, AlertCircle } from 'lucide-react'

const API = '/api'

const CRON_PRESETS = [
  { value: '', label: 'Manual only' },
  { value: '0 2 * * *', label: 'Daily at 2 AM' },
  { value: '0 2 * * 0', label: 'Weekly (Sun 2 AM)' },
  { value: '0 2 1 * *', label: 'Monthly (1st, 2 AM)' },
  { value: '0 */6 * * *', label: 'Every 6 hours' },
]

const emptyForm = {
  name: '',
  host: '',
  ssh_port: 22,
  ssh_user: 'ubuntu',
  ssh_key_path: '',
  ssh_password: '',
  device_path: '/dev/mmcblk0',
  target_dir: '',
  retention_count: 1,
  schedule_cron: '',
  enabled: true
}

export default function Settings({ pis, onRefresh, onNavigate }) {
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState({ ...emptyForm })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const openNew = () => {
    setForm({ ...emptyForm })
    setEditingId(null)
    setShowForm(true)
    setError(null)
  }

  const openEdit = (pi) => {
    setForm({
      name: pi.name,
      host: pi.host,
      ssh_port: pi.ssh_port,
      ssh_user: pi.ssh_user,
      ssh_key_path: pi.ssh_key_path || '',
      ssh_password: '',
      device_path: pi.device_path,
      target_dir: pi.target_dir,
      retention_count: pi.retention_count,
      schedule_cron: pi.schedule_cron || '',
      enabled: !!pi.enabled
    })
    setEditingId(pi.id)
    setShowForm(true)
    setError(null)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditingId(null)
    setError(null)
  }

  const handleChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError(null)

    try {
      const method = editingId ? 'PUT' : 'POST'
      const url = editingId ? `${API}/pis/${editingId}` : `${API}/pis`
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || `HTTP ${res.status}`)
      }

      closeForm()
      onRefresh()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (pi) => {
    if (!confirm(`Delete Pi "${pi.name}"? This will also delete all its backup records.`)) return
    setDeleting(pi.id)
    try {
      await fetch(`${API}/pis/${pi.id}`, { method: 'DELETE' })
      onRefresh()
    } catch {}
    setDeleting(null)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold text-white flex items-center gap-2">
          <HardDrive className="w-5 h-5 text-gray-500" />
          Settings
        </h2>
        <button onClick={openNew} className="btn-primary">
          <Plus className="w-4 h-4" /> Add Pi
        </button>
      </div>

      {/* Pi list */}
      <div className="space-y-3">
        {pis.length === 0 ? (
          <div className="card text-center py-12">
            <HardDrive className="w-12 h-12 text-gray-700 mx-auto mb-3" />
            <p className="text-gray-500 mb-4">No Pis configured yet</p>
            <button onClick={openNew} className="btn-primary">
              <Plus className="w-4 h-4" /> Add Your First Pi
            </button>
          </div>
        ) : (
          pis.map(pi => (
            <div key={pi.id} className="card flex items-center justify-between">
              <div className="flex items-center gap-3">
                <HardDrive className={`w-5 h-5 ${pi.enabled ? 'text-raspberry-500' : 'text-gray-600'}`} />
                <div>
                  <h3 className="font-medium text-white">{pi.name}</h3>
                  <p className="text-xs text-gray-500">{pi.host} &middot; {pi.device_path} &middot; Retention: {pi.retention_count}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {pi.schedule_cron && (
                  <span className="text-xs text-gray-600 font-mono hidden md:inline">{pi.schedule_cron}</span>
                )}
                <button onClick={() => openEdit(pi)} className="btn-secondary btn-sm">
                  <Pencil className="w-3.5 h-3.5" /> Edit
                </button>
                <button
                  onClick={() => handleDelete(pi)}
                  disabled={deleting === pi.id}
                  className="btn-danger btn-sm"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {deleting === pi.id ? '...' : 'Delete'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add/Edit form modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-gray-800">
              <h3 className="text-lg font-semibold text-white">
                {editingId ? 'Edit Pi' : 'Add New Pi'}
              </h3>
              <button onClick={closeForm} className="text-gray-500 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              {error && (
                <div className="flex items-center gap-2 p-3 bg-red-900/30 border border-red-800 rounded-lg text-sm text-red-400">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {error}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="label">Name *</label>
                  <input
                    className="input"
                    placeholder="e.g. pi-hole, media-server"
                    value={form.name}
                    onChange={e => handleChange('name', e.target.value)}
                    required
                  />
                </div>

                <div className="col-span-2">
                  <label className="label">Host *</label>
                  <input
                    className="input"
                    placeholder="IP address or hostname"
                    value={form.host}
                    onChange={e => handleChange('host', e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="label">SSH Port</label>
                  <input
                    type="number"
                    className="input"
                    value={form.ssh_port}
                    onChange={e => handleChange('ssh_port', parseInt(e.target.value) || 22)}
                  />
                </div>

                <div>
                  <label className="label">SSH User</label>
                  <input
                    className="input"
                    value={form.ssh_user}
                    onChange={e => handleChange('ssh_user', e.target.value)}
                  />
                </div>

                <div className="col-span-2">
                  <label className="label">SSH Key Path (optional)</label>
                  <input
                    className="input"
                    placeholder="e.g. /home/user/.ssh/id_rsa"
                    value={form.ssh_key_path}
                    onChange={e => handleChange('ssh_key_path', e.target.value)}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Leave empty to auto-detect keys from ~/.ssh/. Server-side keys only (not browser keys).
                  </p>
                </div>

                <div className="col-span-2">
                  <label className="label">SSH Password (optional)</label>
                  <input
                    type="password"
                    className="input"
                    placeholder="SSH password (fallback if key fails)"
                    value={form.ssh_password}
                    onChange={e => handleChange('ssh_password', e.target.value)}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Falls back to password if key authentication fails. Cleared after save for security.
                  </p>
                </div>

                <div>
                  <label className="label">Device Path</label>
                  <input
                    className="input"
                    value={form.device_path}
                    onChange={e => handleChange('device_path', e.target.value)}
                  />
                </div>

                <div>
                  <label className="label">Retention Count</label>
                  <input
                    type="number"
                    min="1"
                    max="99"
                    className="input"
                    value={form.retention_count}
                    onChange={e => handleChange('retention_count', parseInt(e.target.value) || 1)}
                  />
                </div>

                <div className="col-span-2">
                  <label className="label">Target Directory *</label>
                  <input
                    className="input"
                    placeholder="e.g. /mnt/backup/pi-images"
                    value={form.target_dir}
                    onChange={e => handleChange('target_dir', e.target.value)}
                    required
                  />
                </div>

                <div className="col-span-2">
                  <label className="label">Schedule</label>
                  <select
                    className="input"
                    value={form.schedule_cron}
                    onChange={e => handleChange('schedule_cron', e.target.value)}
                  >
                    {CRON_PRESETS.map(p => (
                      <option key={p.value} value={p.value}>{p.label}</option>
                    ))}
                  </select>
                </div>

                <div className="col-span-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.enabled}
                      onChange={e => handleChange('enabled', e.target.checked)}
                      className="w-4 h-4 rounded border-gray-600 bg-gray-800 text-raspberry-600 focus:ring-raspberry-500"
                    />
                    <span className="text-sm text-gray-300">Enabled</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={closeForm} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  <Check className="w-4 h-4" />
                  {saving ? 'Saving...' : editingId ? 'Update Pi' : 'Add Pi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}