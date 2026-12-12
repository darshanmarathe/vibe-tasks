import { getDatabase } from '../db'
import type { Priority } from '../../src/types/models'

export function getPriorities(): Priority[] {
  return getDatabase().exec('SELECT * FROM priorities ORDER BY ord ASC, id ASC')
}

export function createPriority(data: Omit<Priority, 'id'>): Priority {
  const db = getDatabase()
  const ord = data.ord ?? ((db.getSingle('SELECT COALESCE(MAX(ord), 0) + 10 as nextOrd FROM priorities')?.nextOrd) || 10)
  db.run('INSERT INTO priorities (name, color, ord) VALUES (?, ?, ?)', [data.name, data.color ?? '#a6adc8', ord])
  db.save()
  return db.getSingle('SELECT * FROM priorities WHERE id = ?', [db.getSingle('SELECT last_insert_rowid() as id').id])
}

export function updatePriority(id: number, data: Partial<Priority>): Priority {
  const db = getDatabase()
  const fields: string[] = []
  const values: any[] = []
  if (data.name !== undefined) { fields.push('name = ?'); values.push(data.name) }
  if (data.color !== undefined) { fields.push('color = ?'); values.push(data.color) }
  if (data.ord !== undefined) { fields.push('ord = ?'); values.push(data.ord) }
  if (fields.length > 0) {
    values.push(id)
    db.run(`UPDATE priorities SET ${fields.join(', ')} WHERE id = ?`, values)
  }
  db.save()
  return db.getSingle('SELECT * FROM priorities WHERE id = ?', [id])
}

export function reorderPriorities(items: { id: number; ord: number }[]): void {
  const db = getDatabase()
  for (const item of items) db.run('UPDATE priorities SET ord = ? WHERE id = ?', [item.ord, item.id])
  db.save()
}

export function deletePriority(id: number): void {
  const db = getDatabase()
  db.run('DELETE FROM priorities WHERE id = ?', [id])
  db.save()
}
