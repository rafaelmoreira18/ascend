# demo

Fills a new guest account with 90 days of believable history, inside the transaction of
`POST /auth/demo`. Every row is written in bulk with plain SQL (`jsonb_to_recordset`), about a dozen
statements in all, so creating a demo takes around a tenth of a second.

Like `today`, the seeder is an exception to module boundaries: it writes the tables of other modules
directly, because calling their services 800 times would be slow and would say nothing new.

## A registry of steps

`DemoSeeder` runs the registered steps in ascending `order`. A step is a provider that implements
`DemoSeedStep` and registers itself in `onModuleInit`. A later slice adds demo data from its own module,
without touching this one:

```ts
@Injectable()
export class LearnDemoStep implements DemoSeedStep, OnModuleInit {
  readonly name = 'learn';
  readonly order = 500;
  constructor(private readonly seeder: DemoSeeder, private readonly db: Db) {}
  onModuleInit() { this.seeder.register(this); }
  async run(context: DemoSeedContext) { /* bulk SQL */ }
}

@Module({ imports: [DemoModule], providers: [LearnDemoStep] })
```

The context gives each step the user, locale, time zone, `today`, the planned `days` (each with a mood
and a progress from 0 to 1), a seeded `random()`, the life area ids by key, and `refs`: ids left by
earlier steps (`goal:run10k`, `habit:readPages`, `habit:morning`, `habit:learn`...).

| Order | Step           | Writes                                                                                                                               |
| ----- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 100   | `goals`        | 4 goals in health, intellectual, financial and career; 23 tasks: 12 done, 3 due today, 1 overdue; task XP                            |
| 200   | `habits`       | 8 habits from the template catalog (all five kinds), linked to areas and goals; reschedules the two system habits; logs and habit XP |
| 300   | `wheel`        | 3 assessments about a month apart, 11 scores each, showing change; wheel XP                                                          |
| 400   | `morning`      | Sessions on about 60% of the days with gratitudes and outcomes; marks the `morning` habit; session XP                                |
| 450   | `vision`       | Registered by the vision module (`vision/demo/vision.step.ts`): 9 board images drawn by code, stored in the user's folder, 4 linked to the demo goals |
| 500   | `learn`        | Registered by the learn module (`learn/demo/learn.demo-step.ts`): 4 followed shows with 5 episodes each, listening progress, a queue of 3, and `listening_days` for every day the `learn` habit was logged |
| 900   | `perfect-days` | Reads the logs back and awards the perfect-day bonus with the rule the API uses                                                      |

The first four steps and the last live here; `vision` and `learn` live in the modules that own those
tables and only register themselves. Use an order between 400 and 900 for a step that writes habit
logs, so the last step sees them.

## The story

`demo-plan.ts` decides how each day went: `great` (everything done), `off` (almost nothing) or `normal`
(each habit by its own improving reliability). Great days get more frequent and off days rarer over the
90 days, and the four days before today are great, so the visitor arrives in the middle of a streak.
Today is left open: one habit done, one half way, the morning session waiting, three tasks due.

## Decisions

- The seed is fixed: every visitor gets the same story, shifted so that it ends today. It makes the demo
  predictable to test and to screenshot.
- Texts come in `en` and `pt-BR` (`content/`); habit names reuse the template catalog.
- The ledger written here obeys the same rules as the API; `test/today.e2e-spec.ts` checks it row by row
  and by restating seeded days through the API.
- Learn (followed shows, listening) and vision-board data are seeded by steps of the modules that own
  them (orders 450 and 500), described in their READMEs.
