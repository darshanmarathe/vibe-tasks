import { getDatabase } from '../db'
import type { Project } from '../../src/types/models'

export function getProjects(): Project[] {
  const db = getDatabase()
  const projects = db.exec('SELECT * FROM projects ORDER BY ord ASC, id ASC')
  const projectUsers = db.exec('SELECT project_id, user_id FROM project_users ORDER BY project_id, ord ASC, user_id ASC')
  const usersByProject = new Map<number, number[]>()
  for (const row of projectUsers) {
    const ids = usersByProject.get(row.project_id) ?? []
    ids.push(row.user_id)
    usersByProject.set(row.project_id, ids)
  }
  return projects.map(project => ({
    ...project,
    showOnDashboard: project.showOnDashboard === 0 ? 0 : 1,
    userIds: usersByProject.get(project.id) ?? [],
  }))
}

export function createProject(data: Omit<Project, 'id'>): Project {
  const db = getDatabase()
  const ord = data.ord ?? ((db.getSingle('SELECT COALESCE(MAX(ord), 0) + 10 as nextOrd FROM projects')?.nextOrd) || 10)
  db.run('INSERT INTO projects (name, description, showOnDashboard, frozen, ord) VALUES (?, ?, ?, ?, ?)', [data.name, data.description, data.showOnDashboard ?? 1, data.frozen ?? 0, ord])
  const id = db.getSingle('SELECT last_insert_rowid() as id').id
  saveProjectUsers(id, data.userIds ?? [])
  db.save()
  return getProjects().find(project => project.id === id)!
}

export function updateProject(id: number, data: Partial<Project>): Project {
  const db = getDatabase()
  const fields: string[] = []
  const values: any[] = []
  if (data.name !== undefined) { fields.push('name = ?'); values.push(data.name) }
  if (data.description !== undefined) { fields.push('description = ?'); values.push(data.description) }
  if (data.showOnDashboard !== undefined) { fields.push('showOnDashboard = ?'); values.push(data.showOnDashboard ? 1 : 0) }
  if (data.frozen !== undefined) { fields.push('frozen = ?'); values.push(data.frozen ? 1 : 0) }
  if (data.ord !== undefined) { fields.push('ord = ?'); values.push(data.ord) }
  if (fields.length > 0) {
    values.push(id)
    db.run(`UPDATE projects SET ${fields.join(', ')} WHERE id = ?`, values)
  }
  if (data.userIds !== undefined) {
    saveProjectUsers(id, data.userIds)
  }
  if (fields.length > 0 || data.userIds !== undefined) db.save()
  return getProjects().find(project => project.id === id)!
}

export function deleteProject(id: number): void {
  const db = getDatabase()
  db.run('DELETE FROM project_users WHERE project_id = ?', [id])
  db.run('DELETE FROM projects WHERE id = ?', [id])
  db.save()
}

function saveProjectUsers(projectId: number, userIds: number[]): void {
  const db = getDatabase()
  db.run('DELETE FROM project_users WHERE project_id = ?', [projectId])
  for (const [index, userId] of [...new Set(userIds.map(Number).filter(Number.isInteger))].entries()) {
    db.run('INSERT OR IGNORE INTO project_users (project_id, user_id, ord) VALUES (?, ?, ?)', [projectId, userId, index * 10])
  }
}

export function reorderProjects(items: { id: number; ord: number }[]): void {
  const db = getDatabase()
  for (const item of items) db.run('UPDATE projects SET ord = ? WHERE id = ?', [item.ord, item.id])
  db.save()
}
