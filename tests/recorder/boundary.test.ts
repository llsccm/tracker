import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TRACKER_PROTOCOL_CLASSES } from '@/recorder'

const ROOT_DIR = process.cwd()
const RECORDER_DIR = join(ROOT_DIR, 'src', 'recorder')
const TRACKER_DIR = join(ROOT_DIR, 'src', 'tracker')

function collectSourceFiles(dir: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry)
    if (statSync(fullPath).isDirectory()) {
      files.push(...collectSourceFiles(fullPath))
    } else if (/\.(ts|js)$/.test(entry)) {
      files.push(fullPath)
    }
  }
  return files
}

function extractImportSpecifiers(source: string): string[] {
  const specifiers: string[] = []
  const staticPattern = /\b(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g
  const dynamicPattern = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g

  for (const match of source.matchAll(staticPattern)) {
    specifiers.push(match[1])
  }
  for (const match of source.matchAll(dynamicPattern)) {
    specifiers.push(match[1])
  }
  return specifiers
}

describe('recorder architecture boundary', () => {
  it('forbids src/recorder from importing tracker, handler, or appState modules', () => {
    const violations: string[] = []

    for (const filePath of collectSourceFiles(RECORDER_DIR)) {
      const relPath = relative(ROOT_DIR, filePath).replace(/\\/g, '/')
      const source = readFileSync(filePath, 'utf8')
      for (const specifier of extractImportSpecifiers(source)) {
        const isLocalRecorderImport = specifier.startsWith('./')
        if (!isLocalRecorderImport) {
          violations.push(`${relPath} -> ${specifier}`)
        }
      }
    }

    expect(violations).toEqual([])
  })

  it('forbids src/tracker from referencing src/recorder', () => {
    const violations: string[] = []

    for (const filePath of collectSourceFiles(TRACKER_DIR)) {
      const relPath = relative(ROOT_DIR, filePath).replace(/\\/g, '/')
      const source = readFileSync(filePath, 'utf8')
      for (const specifier of extractImportSpecifiers(source)) {
        if (specifier.includes('recorder')) {
          violations.push(`${relPath} -> ${specifier}`)
        }
      }
    }

    expect(violations).toEqual([])
  })

  it('locks TRACKER_PROTOCOL_CLASSES to the exact 22 replay-supported tracker protocols', () => {
    expect([...TRACKER_PROTOCOL_CLASSES].sort()).toEqual([
      'CGsRoleSpellOptRep',
      'ClientLeavetableRep',
      'GsCFirstPhaseRole',
      'GsCGamephaseNtf',
      'GsCGuoZhanSetCharacter',
      'GsCRoleOptTargetNtf',
      'GsCUpdateRoleDataExNtf',
      'GsCUpdateRoleDataNtf',
      'MsgGameOver',
      'MsgGamePlayCardNtf',
      'MsgGameRoundNtf',
      'MsgGameShowFigure',
      'MsgGameTurnNtf',
      'MsgNtfUseCardType',
      'MsgReconnectGame',
      'MsgReconnectGameHand',
      'PubGsCMoveCard',
      'PubGsCUseCard',
      'PubGsCUseSpell',
      'SmsgGameSetCharacter',
      'decodeGameRecordInitInfo',
      'decodeGsClientUserSeatFlagNtf'
    ])
  })
})
