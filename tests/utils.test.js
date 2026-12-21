import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHTML } from '../js/utils.js';

test('escapa conteúdo dinâmico para contexto HTML e de atributo', () => {
  assert.equal(
    escapeHTML('<img src=x onerror="alert(1)">'),
    '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'
  );
  assert.equal(escapeHTML("O'Reilly & filhos"), 'O&#039;Reilly &amp; filhos');
  assert.equal(escapeHTML(null), '');
});
