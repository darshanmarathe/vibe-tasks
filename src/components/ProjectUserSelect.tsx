import { useEffect, useRef, type CSSProperties } from 'react'
import type { Project, User } from '../types/models'

interface Props {
  projectId: number
  assignedTo: number
  projects: Project[]
  users: User[]
  onChange: (userId: number) => void
  className?: string
  style?: CSSProperties
}

export default function ProjectUserSelect({ projectId, assignedTo, projects, users, onChange, className, style }: Props) {
  const previousProjectId = useRef(projectId)
  const project = projects.find(item => item.id === projectId)
  const projectUsers = users.filter(user => project?.userIds.includes(user.id))
  const assignmentIsAvailable = projectUsers.some(user => user.id === assignedTo)
  const currentUser = users.find(user => user.id === assignedTo)

  useEffect(() => {
    const projectChanged = previousProjectId.current !== projectId
    previousProjectId.current = projectId
    if (projectChanged && assignedTo !== 0 && !assignmentIsAvailable) onChange(0)
  }, [projectId, assignedTo, assignmentIsAvailable, onChange])

  return (
    <select value={assignedTo} onChange={e => onChange(Number(e.target.value))} className={className} style={style}>
      <option value={0}>Unassigned</option>
      {assignedTo !== 0 && !assignmentIsAvailable && <option value={assignedTo}>{currentUser?.name ?? `User #${assignedTo}`} (not mapped)</option>}
      {projectUsers.map(user => <option key={user.id} value={user.id}>{user.name}</option>)}
    </select>
  )
}
