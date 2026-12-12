import { useEffect, useState, useCallback } from 'react'
import type { Project, User } from '../../types/models'

export default function ProjectsTab() {
  const [items, setItems] = useState<Project[]>([])
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [editing, setEditing] = useState<Project | null>(null)
  const [users, setUsers] = useState<User[]>([])
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([])
  const [showOnDashboard, setShowOnDashboard] = useState(true)
  const [frozen, setFrozen] = useState(false)

  const load = useCallback(async () => {
    const [projects, projectUsers] = await Promise.all([window.electronAPI.getProjects(), window.electronAPI.getUsers()])
    setItems(projects)
    setUsers(projectUsers)
  }, [])

  useEffect(() => { load() }, [load])

  const handleSave = async () => {
    if (!name.trim()) return
    if (editing) {
      await window.electronAPI.updateProject(editing.id, { name, description, showOnDashboard: showOnDashboard ? 1 : 0, userIds: selectedUserIds, frozen: frozen ? 1 : 0 })
    } else {
      await window.electronAPI.createProject({ name, description, showOnDashboard: showOnDashboard ? 1 : 0, userIds: selectedUserIds, frozen: frozen ? 1 : 0 })
    }
    clearForm()
    load()
  }

  const clearForm = () => {
    setName('')
    setDescription('')
    setSelectedUserIds([])
    setShowOnDashboard(true)
    setFrozen(false)
    setEditing(null)
  }

  const handleEdit = (item: Project) => {
    setEditing(item)
    setName(item.name)
    setDescription(item.description)
    setSelectedUserIds(item.userIds)
    setShowOnDashboard(item.showOnDashboard !== 0)
    setFrozen(item.frozen === 1)
  }

  const handleDelete = async (id: number) => {
    await window.electronAPI.deleteProject(id)
    load()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Project name" className="flex-1 border rounded-lg px-3 py-2 text-sm" style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)', color: 'var(--text-primary)' }} />
        <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Description (optional)" className="flex-1 border rounded-lg px-3 py-2 text-sm" style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)', color: 'var(--text-primary)' }} />
        <button onClick={handleSave} className="px-4 py-2 rounded-lg text-sm font-semibold" style={{ backgroundColor: 'var(--accent)', color: '#fff' }}>
          {editing ? 'Update' : 'Add'}
        </button>
        {editing && <button onClick={clearForm} className="text-sm" style={{ color: 'var(--text-secondary)' }}>Cancel</button>}
      </div>

      <label className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-primary)' }}>
        <input type="checkbox" checked={showOnDashboard} onChange={e => setShowOnDashboard(e.target.checked)} />
        Show this project on Dashboard
      </label>
      <label className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-primary)' }}>
        <input type="checkbox" checked={frozen} onChange={e => setFrozen(e.target.checked)} />
        Freeze project
      </label>

      <div>
        <p className="text-xs mb-2" style={{ color: 'var(--text-secondary)' }}>Project users</p>
        {users.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Add users in Settings to assign them to projects.</p>
        ) : (
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {users.map(user => (
              <label key={user.id} className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-primary)' }}>
                <input type="checkbox" checked={selectedUserIds.includes(user.id)} onChange={() => setSelectedUserIds(current => current.includes(user.id) ? current.filter(id => id !== user.id) : [...current, user.id])} />
                {user.name}
              </label>
            ))}
          </div>
        )}
        {selectedUserIds.length > 1 && <div className="mt-3 space-y-1">
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Assignment order</p>
          {selectedUserIds.map((id, index) => <div key={id} className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-primary)' }}>
            <span>{users.find(user => user.id === id)?.name ?? `User #${id}`}</span>
            <button type="button" disabled={index === 0} onClick={() => setSelectedUserIds(ids => { const next = [...ids]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next })} style={{ color: index === 0 ? 'var(--text-muted)' : 'var(--accent)' }}>↑</button>
            <button type="button" disabled={index === selectedUserIds.length - 1} onClick={() => setSelectedUserIds(ids => { const next = [...ids]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; return next })} style={{ color: index === selectedUserIds.length - 1 ? 'var(--text-muted)' : 'var(--accent)' }}>↓</button>
          </div>)}
        </div>}
      </div>

      <table className="w-full text-sm">
        <thead>
          <tr className="border-b" style={{ color: 'var(--text-secondary)', borderColor: 'var(--border)' }}>
            <th className="text-left py-2">Name</th>
            <th className="text-left py-2">Description</th>
            <th className="text-left py-2">Users</th>
            <th className="text-left py-2">Dashboard</th>
            <th className="text-left py-2">Project</th>
            <th className="text-left py-2">Order</th>
            <th className="text-right py-2">Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={item.id} className="border-b" style={{ borderColor: 'var(--border)' }}>
              <td className="py-2" style={{ color: 'var(--text-primary)' }}>{item.name}</td>
              <td className="py-2" style={{ color: 'var(--text-secondary)' }}>{item.description}</td>
              <td className="py-2" style={{ color: 'var(--text-secondary)' }}>{item.userIds.map(id => users.find(user => user.id === id)?.name).filter(Boolean).join(', ') || 'None'}</td>
              <td className="py-2" style={{ color: item.showOnDashboard ? 'var(--success)' : 'var(--text-muted)' }}>{item.showOnDashboard ? 'Visible' : 'Hidden'}</td>
              <td className="py-2" style={{ color: item.frozen ? 'var(--warning)' : 'var(--text-muted)' }}>{item.frozen ? '❄ Frozen' : 'Active'}</td>
              <td className="py-2"><button disabled={index === 0} onClick={async () => { const next = [...items]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; await window.electronAPI.reorderProjects(next.map((p, i) => ({ id: p.id, ord: i * 10 }))); load() }} style={{ color: index === 0 ? 'var(--text-muted)' : 'var(--accent)' }}>↑</button> <button disabled={index === items.length - 1} onClick={async () => { const next = [...items]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; await window.electronAPI.reorderProjects(next.map((p, i) => ({ id: p.id, ord: i * 10 }))); load() }} style={{ color: index === items.length - 1 ? 'var(--text-muted)' : 'var(--accent)' }}>↓</button></td>
              <td className="py-2 text-right space-x-2">
                <button onClick={() => handleEdit(item)} className="text-xs" style={{ color: 'var(--accent)' }}>Edit</button>
                <button onClick={() => handleDelete(item.id)} className="text-xs" style={{ color: 'var(--danger)' }}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
