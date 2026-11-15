import { getDatabase } from '../db'
import type { Project } from '../../src/types/models'

export function getProjects(): Project[] {
  const db = getDatabase()
  const projects = db.exec('SELECT * FROM projects ORDER BY id')
  const projectUsers = db.exec('SELECT project_id, user_id FROM project_users ORDER BY user_id')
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
  db.run('INSERT INTO projects (name, description, showOnDashboard) VALUES (?, ?, ?)', [data.name, data.description, data.showOnDashboard ?? 1])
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
  for (const userId of [...new Set(userIds.map(Number).filter(Number.isInteger))]) {
    db.run('INSERT OR IGNORE INTO project_users (project_id, user_id) VALUES (?, ?)', [projectId, userId])
  }
}
