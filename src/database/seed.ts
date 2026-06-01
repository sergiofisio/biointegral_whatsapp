import dataSource from './data-source';
import { ServiceEntity } from './entities';

const services = [
  {
    name: 'Microfisioterapia',
    shortDescription: 'Tecnica manual suave com olhar integrativo para o corpo.',
    description:
      'A Microfisioterapia busca identificar registros de estresse no corpo e estimular processos de autorregulacao, sem substituir acompanhamento medico.',
  },
  {
    name: 'Biodecodage',
    shortDescription: 'Abordagem para compreender relacoes entre sintomas, emocoes e historias.',
    description:
      'O Biodecodage amplia a consciencia sobre possiveis relacoes entre sintomas, emocoes, historias vividas e padroes familiares, sem oferecer diagnostico.',
  },
  {
    name: 'PSYCH-K',
    shortDescription: 'Abordagem voltada a crencas e padroes internos.',
    description:
      'O PSYCH-K apoia processos de transformacao de crencas e padroes internos de forma complementar e respeitosa.',
  },
  {
    name: 'Biorressonancia',
    shortDescription: 'Avaliacao complementar com indicadores de equilibrio geral.',
    description:
      'A biorressonancia pode trazer indicadores complementares sobre equilibrio geral do organismo, sem funcionar como diagnostico medico.',
  },
  {
    name: 'Sessao Diagnostica',
    shortDescription: 'Conversa inicial para entender necessidades e orientar proximos passos.',
    description:
      'A sessao diagnostica acolhe a historia da pessoa e orienta qual caminho integrativo pode fazer sentido, sem prometer resultados.',
  },
  {
    name: 'Atendimento Integrativo Online',
    shortDescription: 'Atendimento integrativo realizado por videochamada.',
    description:
      'Atendimento online para acolher necessidades fisicas, emocionais ou de autoconhecimento dentro de uma abordagem integrativa.',
  },
  {
    name: 'Atendimento Integrativo Presencial',
    shortDescription: 'Atendimento integrativo presencial na clinica.',
    description:
      'Atendimento presencial para pessoas que preferem uma experiencia na clinica, com cuidado acolhedor e complementar.',
  },
];

async function main() {
  await dataSource.initialize();

  const serviceRepository = dataSource.getRepository(ServiceEntity);

  for (const service of services) {
    const existingService = await serviceRepository.findOne({ where: { name: service.name } });

    if (existingService) {
      await serviceRepository.save({
        ...existingService,
        ...service,
      });
      continue;
    }

    await serviceRepository.save(serviceRepository.create(service));
  }
}

main()
  .then(async () => {
    await dataSource.destroy();
  })
  .catch(async (error) => {
    console.error(error);

    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }

    process.exit(1);
  });
