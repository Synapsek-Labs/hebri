import { readKey, writeKey } from './storage'

const prefix = 'hebri.help.v1:'

export const helpScope = (connection: string | null, profile: string) =>
  JSON.stringify([connection || 'local', profile.trim() || 'default'])

export const helpStorageKey = (scope: string, field: string) => `${prefix}${encodeURIComponent(scope)}:${field}`

function storedScopes() {
  try {
    return Object.keys(localStorage).filter(key => key.startsWith(prefix))
  } catch {
    return []
  }
}

function decode(key: string): [string, string, string] | null {
  try {
    const boundary = key.indexOf(':', prefix.length)
    const scope: unknown = JSON.parse(decodeURIComponent(key.slice(prefix.length, boundary)))

    return Array.isArray(scope) && scope.length === 2 && scope.every(value => typeof value === 'string')
      ? [scope[0], scope[1], key.slice(boundary + 1)]
      : null
  } catch {
    return null
  }
}

export function migrateHelpForProfile(from: string, to: string) {
  for (const key of storedScopes()) {
    const scope = decode(key)

    if (scope?.[0] !== 'local' || scope[1] !== from) {
      continue
    }

    const destination = helpStorageKey(helpScope('local', to), scope[2])

    if (readKey(destination) === null) {
      writeKey(destination, readKey(key))
    }

    writeKey(key, null)
  }
}

export function dropHelpForProfile(profile: string, route?: { connectionId?: string; profile?: string }) {
  for (const key of storedScopes()) {
    const scope = decode(key)

    if (!scope) {
      continue
    }

    const matches = route
      ? scope[1] === route.profile?.trim() && (!route.connectionId || scope[0] === route.connectionId.trim())
      : scope[0] === 'local' && scope[1] === profile

    if (matches) {
      writeKey(key, null)
    }
  }
}
