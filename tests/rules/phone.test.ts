import { expect, test } from 'vitest'
import { parsePhone, showPhone } from '../../src/phone.ts'

test.each([
  '012-345 6789',
  '0123456789',
  '(012) 345-6789',
  '+60 12-345 6789',
  '60123456789',
  '0060123456789',
  '+60 (0)12-345 6789',
  '+60 012-345 6789',
  '  012 345 6789  ',
  // Copied from a phone's contacts: a dash that does not break, and invisible marks around the number.
  '\u202a+60 12\u2011345 6789\u202c',
])('%j is stored as +60123456789', (typed) => {
  expect(parsePhone(typed)).toBe('+60123456789')
})

test.each([
  ['03-1234 5678', '+60312345678', 'a landline in Kuala Lumpur'],
  ['04-123 4567', '+6041234567', 'a landline in Penang'],
  ['088-123 456', '+6088123456', 'a landline in Sabah'],
  ['011-2345 6789', '+601123456789', 'a longer mobile number'],
  ['+65 8123 4567', '+6581234567', 'a number from Singapore'],
  ['+44 (0)20 7946 0958', '+442079460958', 'a number from Britain'],
])('%j is stored as %s, %s', (typed, stored) => {
  expect(parsePhone(typed)).toBe(stored)
})

test.each([
  '',
  '-',
  '12345',
  'Ali',
  '012-345 678',
  '012-345 67890',
  '011-234 5678',
  '03-123 4567',
  '012-345 6789 rumah',
  '012-345 6789 / 013-456 7890',
  '65 8123 4567',
  '+60 12-345',
  '+123',
  '+1234567890123456',
  '01+23456789',
])('%j is not a usable number', (typed) => {
  expect(parsePhone(typed)).toBeNull()
})

test.each([
  ['+60123456789', '012-345 6789'],
  ['+601123456789', '011-2345 6789'],
  ['+60312345678', '03-1234 5678'],
  ['+6041234567', '04-123 4567'],
  ['+6088123456', '088-123 456'],
  ['+6581234567', '+6581234567'],
])('%s is shown as %s, which can be typed again', (stored, shown) => {
  expect(showPhone(stored)).toBe(shown)
  expect(parsePhone(shown)).toBe(stored)
})
