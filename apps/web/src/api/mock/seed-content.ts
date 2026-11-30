import type { Locale } from '@ascend/domain';

/**
 * The words of the demo account, in both languages: the same story the API seeds (four goals at different
 * points of their journey, three wheel assessments, mornings with gratitudes and outcomes).
 */

export type DemoGoalKey = 'run10k' | 'read12' | 'emergencyFund' | 'portfolio';

interface GoalText {
  title: string;
  result: string;
  purpose: string;
  /** In the order of the goal's plan in seed-life.ts. */
  tasks: string[];
}

export interface DemoContent {
  goals: Record<DemoGoalKey, GoalText>;
  /** One note per assessment, oldest first. */
  wheelNotes: string[];
  gratitudes: string[];
  outcomes: string[];
}

const EN: DemoContent = {
  goals: {
    run10k: {
      title: 'Run a 10K',
      result: 'Finish a 10 km race in under 60 minutes.',
      purpose: 'To have energy at the end of the day and to prove to myself that I finish what I start.',
      tasks: [
        'Buy proper running shoes',
        'Run 3 km without stopping',
        'Sign up for the race',
        'Run 5 km in under 32 minutes',
        'Book a check-up with the doctor',
        'Long run: 8 km',
        'Run the 10K',
      ],
    },
    read12: {
      title: 'Read 12 books this year',
      result: 'Twelve books finished, each with a one-paragraph note.',
      purpose: 'To think better. Every good decision I made started with something I read.',
      tasks: [
        'List the twelve books',
        'Finish book 9',
        'Finish book 10',
        'Read the last chapter of book 11',
        'Choose book 12',
        'Write a one-page summary of the best book',
      ],
    },
    emergencyFund: {
      title: 'Build a six-month emergency fund',
      result: 'Six months of expenses saved in a separate account.',
      purpose: 'To sleep without worrying about money and to be free to choose my work.',
      tasks: [
        'Add up three months of expenses',
        'Open a separate savings account',
        'Automate the monthly transfer',
        'Cancel two subscriptions I do not use',
        'Renegotiate the internet plan',
      ],
    },
    portfolio: {
      title: 'Ship my portfolio project',
      result: 'The project in production, with a public demo and a README that explains the decisions.',
      purpose: 'To show what I can build, not just say it, and open the door to the work I want.',
      tasks: [
        'Write the scope on one page',
        'Ship the first working slice',
        'Write the README with screenshots',
        'Ask two people for feedback',
        'Publish and share it',
      ],
    },
  },
  wheelNotes: [
    'Starting point. Money and health are what worry me the most.',
    'A month in. More energy, and the budget finally exists. Leisure paid the price.',
    'Health and focus are clearly better. Next: give more time to friends.',
  ],
  gratitudes: [
    'A quiet morning before everyone woke up',
    'My health, which lets me train',
    'The conversation with my mother yesterday',
    'Work that challenges me',
    'A good night of sleep',
    'Coffee on the balcony',
    'A friend who checked in on me',
    'The book I am reading',
    'Having a home to come back to',
    'The progress of the last weeks',
    'A walk in the sun',
    'The people who believe in me',
  ],
  outcomes: [
    'Finish the hardest task before noon',
    'Train even if it is a short session',
    'Be fully present at dinner',
    'Read twenty pages',
    'Send the proposal',
    'Review the budget of the month',
    'Two hours of deep work on the project',
    'Call a friend',
    'No sugar today',
    'Go to bed before eleven',
    'Write the first draft',
    'Drink enough water',
  ],
};

const PT_BR: DemoContent = {
  goals: {
    run10k: {
      title: 'Correr 10 km',
      result: 'Completar uma prova de 10 km em menos de 60 minutos.',
      purpose: 'Ter energia no fim do dia e provar para mim que eu termino o que começo.',
      tasks: [
        'Comprar um tênis de corrida adequado',
        'Correr 3 km sem parar',
        'Fazer a inscrição na prova',
        'Correr 5 km em menos de 32 minutos',
        'Marcar um check-up com o médico',
        'Treino longo: 8 km',
        'Correr os 10 km',
      ],
    },
    read12: {
      title: 'Ler 12 livros este ano',
      result: 'Doze livros concluídos, cada um com uma anotação de um parágrafo.',
      purpose: 'Pensar melhor. Toda boa decisão que tomei começou com algo que li.',
      tasks: [
        'Listar os doze livros',
        'Terminar o livro 9',
        'Terminar o livro 10',
        'Ler o último capítulo do livro 11',
        'Escolher o livro 12',
        'Escrever um resumo de uma página do melhor livro',
      ],
    },
    emergencyFund: {
      title: 'Montar uma reserva de seis meses',
      result: 'Seis meses de despesas guardados em uma conta separada.',
      purpose: 'Dormir sem preocupação com dinheiro e ter liberdade para escolher meu trabalho.',
      tasks: [
        'Somar as despesas de três meses',
        'Abrir uma conta separada para a reserva',
        'Automatizar a transferência mensal',
        'Cancelar duas assinaturas que não uso',
        'Renegociar o plano de internet',
      ],
    },
    portfolio: {
      title: 'Publicar meu projeto de portfólio',
      result: 'O projeto em produção, com demonstração pública e um README que explica as decisões.',
      purpose: 'Mostrar o que sei construir, em vez de só dizer, e abrir a porta para o trabalho que quero.',
      tasks: [
        'Escrever o escopo em uma página',
        'Entregar a primeira fatia funcionando',
        'Escrever o README com capturas de tela',
        'Pedir a opinião de duas pessoas',
        'Publicar e divulgar',
      ],
    },
  },
  wheelNotes: [
    'Ponto de partida. Dinheiro e saúde são o que mais me preocupa.',
    'Um mês depois. Mais energia, e o orçamento finalmente existe. O lazer pagou o preço.',
    'Saúde e foco estão claramente melhores. Próximo passo: dar mais tempo aos amigos.',
  ],
  gratitudes: [
    'Uma manhã tranquila antes de todos acordarem',
    'Minha saúde, que me permite treinar',
    'A conversa com minha mãe ontem',
    'Um trabalho que me desafia',
    'Uma boa noite de sono',
    'O café na varanda',
    'Um amigo que perguntou como eu estava',
    'O livro que estou lendo',
    'Ter uma casa para onde voltar',
    'O progresso das últimas semanas',
    'Uma caminhada no sol',
    'As pessoas que acreditam em mim',
  ],
  outcomes: [
    'Terminar a tarefa mais difícil antes do meio-dia',
    'Treinar, mesmo que seja um treino curto',
    'Estar presente de verdade no jantar',
    'Ler vinte páginas',
    'Enviar a proposta',
    'Revisar o orçamento do mês',
    'Duas horas de trabalho focado no projeto',
    'Ligar para um amigo',
    'Sem açúcar hoje',
    'Dormir antes das onze',
    'Escrever o primeiro rascunho',
    'Beber água suficiente',
  ],
};

export const DEMO_CONTENT: Record<Locale, DemoContent> = { en: EN, 'pt-BR': PT_BR };
