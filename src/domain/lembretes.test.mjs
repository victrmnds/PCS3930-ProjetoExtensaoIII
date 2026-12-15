// Testes das regras do lembrete no aparelho (src/domain/lembretes.ts).
// O Node roda o TypeScript direto (remoção de tipos), sem compilar.
//
//   npm run test:dominio

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { MAXIMO_ADIAMENTOS, MINUTOS_ADIAMENTO } from './doses.ts';
import {
  adiar,
  adiamentosRestantes,
  atualizacaoDeEtapa,
  chaveDoLembrete,
  chavesDaDose,
  dosesDoDia,
  escolherProximaDose,
  etapaNoMomento,
  lembretesParaAgendar,
  ordenarFila,
  podeAdiar,
  REPETICOES_DA_ETAPA_FINAL,
  resultadoDoEnvio,
  statusNoAparelho,
} from './lembretes.ts';

const MIN = 60_000;
const ETAPA = 10; // minutos por etapa
const AGORA = new Date('2026-12-14T12:00:00Z');
const em = (minutos) => new Date(AGORA.getTime() + minutos * MIN);

function dose(extra = {}) {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    previstoPara: em(0),
    status: 'pendente',
    etapaAtual: 0,
    adiamentos: 0,
    adiadoAte: null,
    confirmadoEmLocal: null,
    ...extra,
  };
}

describe('etapas (RN01)', () => {
  test('0 antes do horário, 1 a 3 durante e 3 depois', () => {
    const d = dose();
    assert.equal(etapaNoMomento(d, ETAPA, em(-1)), 0);
    assert.equal(etapaNoMomento(d, ETAPA, em(0)), 1);
    assert.equal(etapaNoMomento(d, ETAPA, em(9)), 1);
    assert.equal(etapaNoMomento(d, ETAPA, em(10)), 2);
    assert.equal(etapaNoMomento(d, ETAPA, em(25)), 3);
    assert.equal(etapaNoMomento(d, ETAPA, em(90)), 3);
  });

  test('o adiamento reinicia o ciclo na etapa 1', () => {
    const d = dose({ adiadoAte: em(15) });
    assert.equal(etapaNoMomento(d, ETAPA, em(14)), 0);
    assert.equal(etapaNoMomento(d, ETAPA, em(15)), 1);
  });
});

describe('status no aparelho (RN06, RN05)', () => {
  test('segue o relógio enquanto a dose está aberta', () => {
    const d = dose();
    assert.equal(statusNoAparelho(d, ETAPA, em(-5)), 'pendente');
    assert.equal(statusNoAparelho(d, ETAPA, em(5)), 'atrasada');
    assert.equal(statusNoAparelho(d, ETAPA, em(30)), 'perdida');
  });

  test('confirmação guardada no aparelho aparece como tomada na hora', () => {
    assert.equal(statusNoAparelho(dose({ confirmadoEmLocal: em(5) }), ETAPA, em(6)), 'tomada');
  });

  test('confirmada depois da etapa 3, ou já perdida, fica tomada com atraso', () => {
    assert.equal(statusNoAparelho(dose({ confirmadoEmLocal: em(40) }), ETAPA, em(41)), 'tomada_com_atraso');
    assert.equal(
      statusNoAparelho(dose({ status: 'perdida', confirmadoEmLocal: em(5) }), ETAPA, em(6)),
      'tomada_com_atraso',
    );
  });

  test('o que veio do servidor como final não muda', () => {
    assert.equal(statusNoAparelho(dose({ status: 'tomada' }), ETAPA, em(50)), 'tomada');
    assert.equal(statusNoAparelho(dose({ status: 'perdida' }), ETAPA, em(-50)), 'perdida');
  });
});

describe('atualização de etapa enviada ao servidor', () => {
  test('pendente vira atrasada com a etapa certa', () => {
    assert.deepEqual(atualizacaoDeEtapa(dose(), ETAPA, em(12)), { status: 'atrasada', etapaAtual: 2 });
  });

  test('nada a fazer se já está igual, se já foi confirmada ou depois da etapa 3', () => {
    assert.equal(atualizacaoDeEtapa(dose({ status: 'atrasada', etapaAtual: 2 }), ETAPA, em(12)), null);
    assert.equal(atualizacaoDeEtapa(dose({ confirmadoEmLocal: em(1) }), ETAPA, em(12)), null);
    assert.equal(atualizacaoDeEtapa(dose(), ETAPA, em(31)), null);
  });
});

describe('lembretes a agendar (RNF03)', () => {
  test('agenda as 3 etapas de uma dose futura, com a etapa 3 repetida', () => {
    assert.equal(REPETICOES_DA_ETAPA_FINAL, 2);
    const lembretes = lembretesParaAgendar([dose({ previstoPara: em(60) })], ETAPA, AGORA);
    assert.deepEqual(
      lembretes.map((l) => [l.etapa, l.repeticao, Math.round((l.em - AGORA) / 1000)]),
      [
        [1, 0, 3600],
        [2, 0, 4200],
        [3, 0, 4800],
        [3, 1, 5000],
        [3, 2, 5200],
      ],
    );
    assert.equal(lembretes[0].chave, chaveDoLembrete(dose().id, 1));
    assert.doesNotMatch(lembretes[0].chave, /[-:]/);
    assert.deepEqual(new Set(chavesDaDose(dose().id)), new Set(lembretes.map((l) => l.chave)));
  });

  test('pula etapas que já passaram, doses fechadas e confirmadas no aparelho', () => {
    const lembretes = lembretesParaAgendar(
      [
        dose({ id: 'a', previstoPara: em(-26) }),
        dose({ id: 'b', status: 'tomada' }),
        dose({ id: 'c', status: 'perdida' }),
        dose({ id: 'd', previstoPara: em(30), confirmadoEmLocal: em(-1) }),
      ],
      ETAPA,
      AGORA,
    );
    assert.deepEqual(
      lembretes.map((l) => `${l.doseId}${l.etapa}.${l.repeticao}`),
      ['a3.2'],
    );
  });

  test('usa adiado_ate como início do ciclo', () => {
    const lembretes = lembretesParaAgendar([dose({ previstoPara: em(-5), adiadoAte: em(5) })], ETAPA, AGORA);
    assert.deepEqual(
      lembretes.filter((l) => l.repeticao === 0).map((l) => l.em.getTime()),
      [em(5), em(15), em(25)].map((d) => d.getTime()),
    );
  });

  test('respeita a janela de 48 h e o limite, ficando com as mais próximas', () => {
    const doses = Array.from({ length: 30 }, (_, i) =>
      dose({ id: `d${String(i).padStart(2, '0')}`, previstoPara: em(60 * (i + 1)) }),
    );
    doses.push(dose({ id: 'longe', previstoPara: em(49 * 60) }));
    const lembretes = lembretesParaAgendar(doses, ETAPA, AGORA, 12);
    assert.equal(lembretes.length, 12);
    assert.ok(lembretes.every((l, i) => i === 0 || lembretes[i - 1].em <= l.em));
    assert.equal(lembretes.at(-1).doseId, 'd02');
    assert.ok(!lembretesParaAgendar(doses, ETAPA, AGORA, 500).some((l) => l.doseId === 'longe'));
  });
});

describe('"Daqui a pouco" (RN03)', () => {
  test('adia a partir de agora e reinicia na etapa 1', () => {
    const resultado = adiar(dose({ status: 'atrasada', etapaAtual: 2 }), em(12));
    assert.deepEqual(resultado, {
      status: 'atrasada',
      etapaAtual: 0,
      adiamentos: 1,
      adiadoAte: em(12 + MINUTOS_ADIAMENTO),
    });
  });

  test('respeita o limite de adiamentos', () => {
    const d = dose({ adiamentos: MAXIMO_ADIAMENTOS });
    assert.equal(podeAdiar(d, em(5)), false);
    assert.equal(adiar(d, em(5)), null);
    assert.equal(adiamentosRestantes(d), 0);
    assert.equal(adiamentosRestantes(dose({ adiamentos: 1 })), MAXIMO_ADIAMENTOS - 1);
  });

  test('não adia antes do horário, dose fechada ou já confirmada', () => {
    assert.equal(podeAdiar(dose(), em(-1)), false);
    assert.equal(podeAdiar(dose({ status: 'perdida' }), em(40)), false);
    assert.equal(podeAdiar(dose({ confirmadoEmLocal: em(1) }), em(2)), false);
  });
});

describe('tela "Hoje"', () => {
  test('destaca a dose tocando agora antes da próxima do horário', () => {
    const doses = [
      dose({ id: 'futura', previstoPara: em(60) }),
      dose({ id: 'tocando', previstoPara: em(-5) }),
      dose({ id: 'tomada', previstoPara: em(-60), status: 'tomada' }),
    ];
    assert.equal(escolherProximaDose(doses, ETAPA, AGORA).id, 'tocando');
    assert.equal(escolherProximaDose(doses.slice(0, 1), ETAPA, AGORA).id, 'futura');
    assert.equal(escolherProximaDose([doses[2]], ETAPA, AGORA), null);
  });

  test('lista só as doses do dia, em ordem', () => {
    const dia = new Date(2026, 11, 14, 15);
    const doses = [
      { id: 'b', previstoPara: new Date(2026, 11, 14, 20) },
      { id: 'a', previstoPara: new Date(2026, 11, 14, 8) },
      { id: 'amanha', previstoPara: new Date(2026, 11, 15, 0) },
      { id: 'ontem', previstoPara: new Date(2026, 11, 13, 23, 59) },
    ];
    assert.deepEqual(
      dosesDoDia(doses, dia).map((d) => d.id),
      ['a', 'b'],
    );
  });
});

describe('fila offline (RNF04)', () => {
  test('envia as mais antigas primeiro', () => {
    const fila = ordenarFila([
      { doseId: 'b', confirmadoEm: em(5), tentativas: 0 },
      { doseId: 'a', confirmadoEm: em(1), tentativas: 3 },
    ]);
    assert.deepEqual(
      fila.map((i) => i.doseId),
      ['a', 'b'],
    );
  });

  test('confirmação que já existe no servidor conta como enviada', () => {
    assert.equal(resultadoDoEnvio(null), 'enviado');
    assert.equal(resultadoDoEnvio('23505'), 'enviado');
    assert.equal(resultadoDoEnvio('23503'), 'descartar');
    assert.equal(resultadoDoEnvio('42501'), 'tentar_depois');
    assert.equal(resultadoDoEnvio('PGRST301'), 'tentar_depois');
  });
});
