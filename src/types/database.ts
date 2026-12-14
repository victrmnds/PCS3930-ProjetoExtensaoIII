// Tipos do banco no formato do `supabase gen types typescript`.
// Escrito à mão a partir de supabase/migrations enquanto o grupo não tem um
// projeto Supabase rodando. Depois de `npm run db:start`, regenere com
// `npm run db:types` e confira o diff: o gerado substitui este arquivo.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      usuarios: {
        Row: {
          id: string;
          nome: string;
          contato: string | null;
          perfil: Database['public']['Enums']['perfil_usuario'];
          tamanho_fonte: 'normal' | 'grande' | 'muito_grande';
          fuso_horario: string;
          minutos_por_etapa: number;
          consentimento_em: string | null;
          criado_em: string;
        };
        Insert: never;
        Update: {
          nome?: string;
          contato?: string | null;
          tamanho_fonte?: 'normal' | 'grande' | 'muito_grande';
          fuso_horario?: string;
          minutos_por_etapa?: number;
          consentimento_em?: string | null;
        };
        Relationships: [];
      };
      convites: {
        Row: {
          codigo: string;
          criado_por: string;
          criado_em: string;
          expira_em: string;
          usado_em: string | null;
          usado_por: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      vinculos: {
        Row: {
          id: string;
          idoso_id: string;
          responsavel_id: string;
          ativo: boolean;
          criado_em: string;
        };
        Insert: never;
        Update: { ativo?: boolean };
        Relationships: [
          {
            foreignKeyName: 'vinculos_idoso_id_fkey';
            columns: ['idoso_id'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'vinculos_responsavel_id_fkey';
            columns: ['responsavel_id'];
            isOneToOne: false;
            referencedRelation: 'usuarios';
            referencedColumns: ['id'];
          },
        ];
      };
      remedios: {
        Row: {
          id: string;
          idoso_id: string;
          nome: string;
          dosagem: string;
          foto_referencia_path: string | null;
          observacoes: string | null;
          ativo: boolean;
          arquivado_em: string | null;
          criado_por: string | null;
          criado_em: string;
          atualizado_em: string;
        };
        Insert: {
          id?: string;
          idoso_id: string;
          nome: string;
          dosagem: string;
          foto_referencia_path?: string | null;
          observacoes?: string | null;
          ativo?: boolean;
          arquivado_em?: string | null;
        };
        Update: {
          nome?: string;
          dosagem?: string;
          foto_referencia_path?: string | null;
          observacoes?: string | null;
          ativo?: boolean;
          arquivado_em?: string | null;
        };
        Relationships: [];
      };
      horarios: {
        Row: {
          id: string;
          remedio_id: string;
          hora: string;
          recorrencia: Database['public']['Enums']['tipo_recorrencia'];
          dias_semana: number[] | null;
          intervalo_horas: number | null;
          data_inicio: string;
          data_fim: string | null;
          ativo: boolean;
          criado_em: string;
        };
        Insert: {
          id?: string;
          remedio_id: string;
          hora: string;
          recorrencia?: Database['public']['Enums']['tipo_recorrencia'];
          dias_semana?: number[] | null;
          intervalo_horas?: number | null;
          data_inicio?: string;
          data_fim?: string | null;
          ativo?: boolean;
        };
        Update: {
          hora?: string;
          recorrencia?: Database['public']['Enums']['tipo_recorrencia'];
          dias_semana?: number[] | null;
          intervalo_horas?: number | null;
          data_inicio?: string;
          data_fim?: string | null;
          ativo?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'horarios_remedio_id_fkey';
            columns: ['remedio_id'];
            isOneToOne: false;
            referencedRelation: 'remedios';
            referencedColumns: ['id'];
          },
        ];
      };
      doses: {
        Row: {
          id: string;
          horario_id: string;
          idoso_id: string;
          previsto_para: string;
          status: Database['public']['Enums']['status_dose'];
          etapa_atual: number;
          adiamentos: number;
          adiado_ate: string | null;
          atualizado_em: string;
        };
        Insert: {
          id?: string;
          horario_id: string;
          previsto_para: string;
          status?: 'pendente' | 'atrasada';
          etapa_atual?: number;
          adiamentos?: number;
          adiado_ate?: string | null;
        };
        Update: {
          status?: 'pendente' | 'atrasada';
          etapa_atual?: number;
          adiamentos?: number;
          adiado_ate?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'doses_horario_id_fkey';
            columns: ['horario_id'];
            isOneToOne: false;
            referencedRelation: 'horarios';
            referencedColumns: ['id'];
          },
        ];
      };
      confirmacoes: {
        Row: {
          id: string;
          dose_id: string;
          foto_path: string | null;
          confirmado_em: string;
          confirmado_por: string | null;
          recebido_em: string;
        };
        Insert: {
          id?: string;
          dose_id: string;
          foto_path?: string | null;
          confirmado_em?: string;
        };
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'confirmacoes_dose_id_fkey';
            columns: ['dose_id'];
            isOneToOne: true;
            referencedRelation: 'doses';
            referencedColumns: ['id'];
          },
        ];
      };
      alertas: {
        Row: {
          id: string;
          dose_id: string;
          responsavel_id: string;
          enviado_em: string;
          push_enviado_em: string | null;
          lido_em: string | null;
        };
        Insert: never;
        Update: { lido_em?: string | null };
        Relationships: [
          {
            foreignKeyName: 'alertas_dose_id_fkey';
            columns: ['dose_id'];
            isOneToOne: false;
            referencedRelation: 'doses';
            referencedColumns: ['id'];
          },
        ];
      };
      dispositivos: {
        Row: {
          id: string;
          usuario_id: string;
          expo_push_token: string;
          plataforma: 'android' | 'ios' | 'web';
          atualizado_em: string;
        };
        Insert: {
          id?: string;
          expo_push_token: string;
          plataforma: 'android' | 'ios' | 'web';
        };
        Update: {
          expo_push_token?: string;
          plataforma?: 'android' | 'ios' | 'web';
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      gerar_convite: { Args: Record<PropertyKey, never>; Returns: string };
      aceitar_convite: { Args: { p_codigo: string }; Returns: string };
      gerar_doses: { Args: { p_idoso: string }; Returns: number };
    };
    Enums: {
      perfil_usuario: 'idoso' | 'responsavel';
      tipo_recorrencia: 'diaria' | 'dias_semana' | 'intervalo_horas';
      status_dose: 'pendente' | 'atrasada' | 'tomada' | 'tomada_com_atraso' | 'perdida';
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type Public = Database['public'];

export type Tabela<T extends keyof Public['Tables']> = Public['Tables'][T]['Row'];
export type NovaLinha<T extends keyof Public['Tables']> = Public['Tables'][T]['Insert'];
export type Enum<T extends keyof Public['Enums']> = Public['Enums'][T];
