import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getContentType } from '../lib/Utils/messages.js'

test('getContentType recognizes standard message fields', () => {
  assert.equal(getContentType({ conversation: 'hello' }), 'conversation')
  assert.equal(getContentType({ imageMessage: {} }), 'imageMessage')
  assert.equal(getContentType({ pollCreationMessageV3: {} }), 'pollCreationMessageV3')
})

test('getContentType recognizes single-field WAProto members without Message suffix', () => {
  assert.equal(getContentType({ call: {} }), 'call')
  assert.equal(getContentType({ chat: {} }), 'chat')
  assert.equal(getContentType({ protocolMessage: {} }), 'protocolMessage')
})

test('getContentType ignores metadata-only and ambiguous objects', () => {
  assert.equal(getContentType({ senderKeyDistributionMessage: {} }), undefined)
  assert.equal(getContentType({ messageContextInfo: {} }), undefined)
  assert.equal(getContentType({ call: {}, chat: {} }), undefined)
  assert.equal(getContentType(null), undefined)
  assert.equal(getContentType('hello'), undefined)
})