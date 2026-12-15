import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { Botao, Tela, Texto } from '@/components/ui';
import { Cores, Espaco } from '@/constants/tema';
import { ROTULO_STATUS, type StatusDose } from '@/domain/doses';
import { useSessao } from '@/lib/sessao';
import { supabase } from '@/lib/supabase';

type DoseDoDia = {
  id: string;
  previstoPara: Date;
  status: StatusDose;
  nome: string;
  dosagem: string;
};

const COR_STATUS: Record<StatusDose, 'texto' | 'sucesso' | 'alerta' | 'erro'> = {
  pendente: 'texto',
  atrasada: 'alerta',
  tomada: 'sucesso',
  tomada_com_atraso: 'sucesso',
  perdida: 'erro',
};

const formatarHora = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/**
 * Tela "Hoje" (seção 8): lista do dia com status. Esqueleto — falta a próxima
 * dose em destaque, o botão "Tomei" com câmera e o cache offline.
 */
export default function Hoje() {
  const { usuario, sair } = useSessao();
  const [doses, setDoses] = useState<DoseDoDia[] | null>(null);
  const [erro, setErro] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!usuario) return;
      let ativo = true;
      const inicio = new Date();
      inicio.setHours(0, 0, 0, 0);
      const fim = new Date(inicio);
      fim.setDate(fim.getDate() + 1);

      supabase
        .rpc('gerar_doses', { p_idoso: usuario.id })
        .then(() =>
          supabase
            .from('doses')
            .select('id, previsto_para, status, horarios(remedios(nome, dosagem))')
            .eq('idoso_id', usuario.id)
            .gte('previsto_para', inicio.toISOString())
            .lt('previsto_para', fim.toISOString())
            .order('previsto_para'),
        )
        .then(({ data, error }) => {
          if (!ativo) return;
          setErro(!!error);
          setDoses(
            (data ?? []).map((d) => ({
              id: d.id,
              previstoPara: new Date(d.previsto_para),
              status: d.status,
              nome: d.horarios?.remedios?.nome ?? 'Remédio',
              dosagem: d.horarios?.remedios?.dosagem ?? '',
            })),
          );
        });

      return () => {
        ativo = false;
      };
    }, [usuario]),
  );

  return (
    <Tela>
      <Texto tipo="titulo">Olá, {usuario?.nome}</Texto>
      <Texto tipo="destaque">Seus remédios de hoje</Texto>

      {erro ? <Texto cor="erro">Sem internet. Tente de novo daqui a pouco.</Texto> : null}
      {doses?.length === 0 ? <Texto>Nenhum remédio para hoje.</Texto> : null}

      {doses?.map((dose) => (
        <View
          key={dose.id}
          style={estilos.cartao}
          accessible
          accessibilityLabel={`${formatarHora(dose.previstoPara)}, ${dose.nome}, ${ROTULO_STATUS[dose.status]}`}>
          <Texto tipo="titulo">{formatarHora(dose.previstoPara)}</Texto>
          <Texto tipo="destaque" negrito>
            {dose.nome}
          </Texto>
          <Texto cor="textoSecundario">{dose.dosagem}</Texto>
          <Texto negrito cor={COR_STATUS[dose.status]}>
            {ROTULO_STATUS[dose.status]}
          </Texto>
        </View>
      ))}

      {/* A ação principal desta tela será "Tomei" (frente B); por isso aqui só há botões secundários. */}
      <Botao titulo="Meus remédios" variante="secundario" onPress={() => router.push('/remedios')} />
      <Botao titulo="Quem me acompanha" variante="secundario" onPress={() => router.push('/acompanhantes')} />
      <Botao titulo="Sair" variante="secundario" onPress={sair} />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    borderWidth: 2,
    borderColor: Cores.borda,
    borderRadius: 16,
    padding: Espaco.tres,
    gap: Espaco.um,
  },
});
