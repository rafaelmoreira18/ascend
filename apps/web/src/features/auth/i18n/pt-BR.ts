import type { AuthDictionary } from './en';

export const ptBR: AuthDictionary = {
  landing: {
    promise: 'Viva de propósito.',
    sub: 'Hábitos, metas e um ritual da manhã em um instrumento calmo. Veja onde você está, decida o que importa e aja todos os dias.',
    tryDemo: 'Experimentar a demonstração',
    signIn: 'Entrar com e-mail',
    demoNote: 'Sem cadastro. Uma conta privada com 90 dias de dados de exemplo, apagada depois de 24 horas.',
    proofs: {
      kinds: {
        title: 'Cinco tipos de hábito.',
        body: 'Construir, largar, contar, cronometrar ou semanal, cada um com o controle certo.',
      },
      offline: {
        title: 'Funciona sem conexão.',
        body: 'Marque em qualquer lugar. Sincroniza quando a conexão voltar.',
      },
      private: {
        title: 'Só seu.',
        body: 'Cada conta é isolada no banco de dados, inclusive a demonstração.',
      },
    },
  },
  signIn: {
    title: 'Entrar com e-mail',
    body: 'Enviamos um link que faz o seu acesso. Não há senha para lembrar.',
    email: 'E-mail',
    placeholder: 'voce@exemplo.com',
    send: 'Enviar o link',
    invalid: 'Informe um e-mail válido.',
    sentTitle: 'Confira sua caixa de entrada',
    sentBody:
      'Se {{email}} puder entrar, um link está a caminho. Ele funciona uma vez e expira em 15 minutos.',
    useAnother: 'Usar outro e-mail',
  },
  link: {
    verifying: 'Entrando…',
    invalidTitle: 'Este link expirou',
    invalidBody: 'Links de acesso funcionam uma vez e duram 15 minutos. Peça um novo e abra neste aparelho.',
    missingTitle: 'Este link está incompleto',
    missingBody: 'Abra de novo o link do e-mail, ou peça um novo.',
    requestNew: 'Enviar um novo link',
  },
};
