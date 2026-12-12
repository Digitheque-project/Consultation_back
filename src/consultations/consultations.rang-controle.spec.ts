import { ConsultationsService } from './consultations.service';

// Rang des contrôles (1er, 2e, 3e…) : demande du docteur, 12/12/2026 — un contrôle après
// sortie d'hospitalisation est le « 1er contrôle », le suivant programmé par le médecin le
// « 2e », etc. Le rang ne doit jamais glisser quand la consultation est enregistrée puis
// terminée.
describe('ConsultationsService : rang des contrôles', () => {
  let prisma: any;
  let service: ConsultationsService;

  const monter = (consultation: any, existant: any) => {
    prisma = {
      consultation: {
        findUnique: jest.fn().mockResolvedValue(consultation),
        findFirst: jest.fn().mockResolvedValue(existant),
        create: jest.fn(({ data }) => Promise.resolve({ id: 99, ...data })),
        update: jest.fn(({ where, data }) => Promise.resolve({ id: where.id, ...data })),
      },
    };
    service = new ConsultationsService(prisma);
    jest.spyOn(service as any, 'ensureMedecinQuota').mockResolvedValue(undefined);
    jest.spyOn(service as any, 'notifyOurService').mockResolvedValue(undefined);
  };

  const premierControle = {
    id: 62, patientId: 'pat', medecinId: 'doc', ordreControle: 1, typeVisite: 'CONTROLE',
    heure: '14:00', urgence: false, date: new Date('2026-12-14'), termine: false,
    chuSource: 'chu', serviceSource: 'Chirurgie',
  };

  it('1er contrôle → « Enregistrer le contrôle » : le suivant est le 2e, le 1er reste le 1er', async () => {
    monter(premierControle, null);
    const r: any = await service.traiterConsultation(62, { action: 'controle', rdvDate: '2026-12-28' }, 'doc');
    const creation = prisma.consultation.create.mock.calls[0][0].data;
    expect(creation.ordreControle).toBe(2);
    expect(creation.serviceSource).toBe('Chirurgie');
    expect(creation.chuSource).toBe('chu');
    const majParent = prisma.consultation.update.mock.calls.find((c: any) => c[0].where.id === 62)[0].data;
    expect(majParent.ordreControle).toBe(1);
    expect(r.consultation.controleLabel).toBe('2e contrôle');
  });

  it('fin de consultation après « Enregistrer le contrôle » : le 2e contrôle n’est pas renuméroté en 3e', async () => {
    // Données déjà enregistrées par l'ancien code : le 1er contrôle porte le rang 2.
    const parentApresEnregistrement = { ...premierControle, statut: 'EN_ATTENTE_CONTROLE', ordreControle: 2 };
    const suivant = { id: 63, consultationParenteId: 62, typeVisite: 'CONTROLE', termine: false, ordreControle: 2 };
    monter(parentApresEnregistrement, suivant);
    const r = await (service as any).createControlFollowUp(parentApresEnregistrement, 'doc', { rdvDate: '2026-12-28' });
    expect(prisma.consultation.create).not.toHaveBeenCalled();
    expect(r.ordreControle).toBe(2);
    expect(r.serviceSource).toBe('Chirurgie');
  });

  it('consultation initiale : son premier contrôle est le « 1er contrôle », même après la fin', async () => {
    const initiale = { ...premierControle, id: 10, typeVisite: 'INITIAL', ordreControle: null, chuSource: null, serviceSource: null };
    monter(initiale, null);
    await service.traiterConsultation(10, { action: 'controle', rdvDate: '2026-12-20' }, 'doc');
    expect(prisma.consultation.create.mock.calls[0][0].data.ordreControle).toBe(1);
    // Fin de consultation : la consultation initiale porte désormais le rang 1 (file des contrôles).
    const initialeEnregistree = { ...initiale, ordreControle: 1 };
    const suivant = { id: 11, consultationParenteId: 10, typeVisite: 'CONTROLE', termine: false, ordreControle: 1 };
    monter(initialeEnregistree, suivant);
    const r = await (service as any).createControlFollowUp(initialeEnregistree, 'doc', { rdvDate: '2026-12-20' });
    expect(r.ordreControle).toBe(1);
  });
});
