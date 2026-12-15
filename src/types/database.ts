export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      alertas: {
        Row: {
          dose_id: string
          enviado_em: string
          id: string
          lido_em: string | null
          push_enviado_em: string | null
          responsavel_id: string
        }
        ComputedFields: never
        Insert: {
          dose_id: string
          enviado_em?: string
          id?: string
          lido_em?: string | null
          push_enviado_em?: string | null
          responsavel_id: string
        }
        Update: {
          dose_id?: string
          enviado_em?: string
          id?: string
          lido_em?: string | null
          push_enviado_em?: string | null
          responsavel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "alertas_dose_id_fkey"
            columns: ["dose_id"]
            isOneToOne: false
            referencedRelation: "doses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alertas_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      confirmacoes: {
        Row: {
          confirmado_em: string
          confirmado_por: string | null
          dose_id: string
          foto_path: string | null
          id: string
          recebido_em: string
        }
        ComputedFields: never
        Insert: {
          confirmado_em?: string
          confirmado_por?: string | null
          dose_id: string
          foto_path?: string | null
          id?: string
          recebido_em?: string
        }
        Update: {
          confirmado_em?: string
          confirmado_por?: string | null
          dose_id?: string
          foto_path?: string | null
          id?: string
          recebido_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "confirmacoes_confirmado_por_fkey"
            columns: ["confirmado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "confirmacoes_dose_id_fkey"
            columns: ["dose_id"]
            isOneToOne: true
            referencedRelation: "doses"
            referencedColumns: ["id"]
          },
        ]
      }
      convites: {
        Row: {
          codigo: string
          criado_em: string
          criado_por: string
          expira_em: string
          usado_em: string | null
          usado_por: string | null
        }
        ComputedFields: never
        Insert: {
          codigo: string
          criado_em?: string
          criado_por: string
          expira_em?: string
          usado_em?: string | null
          usado_por?: string | null
        }
        Update: {
          codigo?: string
          criado_em?: string
          criado_por?: string
          expira_em?: string
          usado_em?: string | null
          usado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "convites_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "convites_usado_por_fkey"
            columns: ["usado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      dispositivos: {
        Row: {
          atualizado_em: string
          expo_push_token: string
          id: string
          plataforma: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          expo_push_token: string
          id?: string
          plataforma: string
          usuario_id?: string
        }
        Update: {
          atualizado_em?: string
          expo_push_token?: string
          id?: string
          plataforma?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dispositivos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      doses: {
        Row: {
          adiado_ate: string | null
          adiamentos: number
          atualizado_em: string
          etapa_atual: number
          horario_id: string
          id: string
          idoso_id: string
          previsto_para: string
          status: Database["public"]["Enums"]["status_dose"]
        }
        ComputedFields: never
        Insert: {
          adiado_ate?: string | null
          adiamentos?: number
          atualizado_em?: string
          etapa_atual?: number
          horario_id: string
          id?: string
          idoso_id: string
          previsto_para: string
          status?: Database["public"]["Enums"]["status_dose"]
        }
        Update: {
          adiado_ate?: string | null
          adiamentos?: number
          atualizado_em?: string
          etapa_atual?: number
          horario_id?: string
          id?: string
          idoso_id?: string
          previsto_para?: string
          status?: Database["public"]["Enums"]["status_dose"]
        }
        Relationships: [
          {
            foreignKeyName: "doses_horario_id_fkey"
            columns: ["horario_id"]
            isOneToOne: false
            referencedRelation: "horarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doses_idoso_id_fkey"
            columns: ["idoso_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      horarios: {
        Row: {
          ativo: boolean
          criado_em: string
          data_fim: string | null
          data_inicio: string
          dias_semana: number[] | null
          hora: string
          id: string
          intervalo_horas: number | null
          recorrencia: Database["public"]["Enums"]["tipo_recorrencia"]
          remedio_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          criado_em?: string
          data_fim?: string | null
          data_inicio?: string
          dias_semana?: number[] | null
          hora: string
          id?: string
          intervalo_horas?: number | null
          recorrencia?: Database["public"]["Enums"]["tipo_recorrencia"]
          remedio_id: string
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          data_fim?: string | null
          data_inicio?: string
          dias_semana?: number[] | null
          hora?: string
          id?: string
          intervalo_horas?: number | null
          recorrencia?: Database["public"]["Enums"]["tipo_recorrencia"]
          remedio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "horarios_remedio_id_fkey"
            columns: ["remedio_id"]
            isOneToOne: false
            referencedRelation: "remedios"
            referencedColumns: ["id"]
          },
        ]
      }
      remedios: {
        Row: {
          arquivado_em: string | null
          ativo: boolean
          atualizado_em: string
          criado_em: string
          criado_por: string | null
          dosagem: string
          foto_referencia_path: string | null
          id: string
          idoso_id: string
          nome: string
          observacoes: string | null
        }
        ComputedFields: never
        Insert: {
          arquivado_em?: string | null
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          dosagem: string
          foto_referencia_path?: string | null
          id?: string
          idoso_id: string
          nome: string
          observacoes?: string | null
        }
        Update: {
          arquivado_em?: string | null
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          dosagem?: string
          foto_referencia_path?: string | null
          id?: string
          idoso_id?: string
          nome?: string
          observacoes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "remedios_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remedios_idoso_id_fkey"
            columns: ["idoso_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      usuarios: {
        Row: {
          consentimento_em: string | null
          contato: string | null
          criado_em: string
          fuso_horario: string
          id: string
          minutos_por_etapa: number
          nome: string
          perfil: Database["public"]["Enums"]["perfil_usuario"]
          tamanho_fonte: string
        }
        ComputedFields: never
        Insert: {
          consentimento_em?: string | null
          contato?: string | null
          criado_em?: string
          fuso_horario?: string
          id: string
          minutos_por_etapa?: number
          nome: string
          perfil: Database["public"]["Enums"]["perfil_usuario"]
          tamanho_fonte?: string
        }
        Update: {
          consentimento_em?: string | null
          contato?: string | null
          criado_em?: string
          fuso_horario?: string
          id?: string
          minutos_por_etapa?: number
          nome?: string
          perfil?: Database["public"]["Enums"]["perfil_usuario"]
          tamanho_fonte?: string
        }
        Relationships: []
      }
      vinculos: {
        Row: {
          ativo: boolean
          criado_em: string
          id: string
          idoso_id: string
          responsavel_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          criado_em?: string
          id?: string
          idoso_id: string
          responsavel_id: string
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          id?: string
          idoso_id?: string
          responsavel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vinculos_idoso_id_fkey"
            columns: ["idoso_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vinculos_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      aceitar_convite: { Args: { p_codigo: string }; Returns: string }
      eh_responsavel_de: { Args: { p_idoso: string }; Returns: boolean }
      esta_vinculado_a: { Args: { p_outro: string }; Returns: boolean }
      gerar_convite: { Args: Record<PropertyKey, never>; Returns: string }
      gerar_doses: { Args: { p_idoso: string }; Returns: number }
      gerar_doses_internas: {
        Args: { p_ate?: string; p_idoso?: string }
        Returns: number
      }
      idoso_da_dose: { Args: { p_dose: string }; Returns: string }
      idoso_do_remedio: { Args: { p_remedio: string }; Returns: string }
      marcar_doses_perdidas: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      pode_acessar_idoso: { Args: { p_idoso: string }; Returns: boolean }
      reservar_alertas_para_push: {
        Args: { p_limite?: number }
        Returns: {
          alerta_id: string
          dose_id: string
          hora_prevista: string
          idoso_id: string
          idoso_nome: string
          remedio_nome: string
          responsavel_id: string
          tokens: string[]
        }[]
      }
      uuid_ou_nulo: { Args: { p_texto: string }; Returns: string }
    }
    Enums: {
      perfil_usuario: "idoso" | "responsavel"
      status_dose:
        | "pendente"
        | "atrasada"
        | "tomada"
        | "tomada_com_atraso"
        | "perdida"
      tipo_recorrencia: "diaria" | "dias_semana" | "intervalo_horas"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      perfil_usuario: ["idoso", "responsavel"],
      status_dose: [
        "pendente",
        "atrasada",
        "tomada",
        "tomada_com_atraso",
        "perdida",
      ],
      tipo_recorrencia: ["diaria", "dias_semana", "intervalo_horas"],
    },
  },
} as const
