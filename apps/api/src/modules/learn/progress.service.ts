import { Injectable } from '@nestjs/common';
import { creditedSeconds, dayOf, isEpisodeFinished, isWritableDay, listenedMinutes } from '@ascend/domain';
import { AppError, notFound } from '../../common/app-error';
import type { AuthContext } from '../../common/auth-context';
import { XpService } from '../xp/xp.service';
import type { ProgressInputDto } from './dto/podcast-input.dto';
import type { LearnHabitUpdateDto, ListeningProgressDto } from './dto/progress.dto';
import { LearnHabitFeeder } from './learn-habit.feeder';
import { ListeningSql } from './listening.sql';

@Injectable()
export class ProgressService {
  constructor(
    private readonly listening: ListeningSql,
    private readonly feeder: LearnHabitFeeder,
    private readonly xp: XpService,
  ) {}

  /**
   * A report from the player. Two things travel in it and are treated differently:
   * - the position is a state (the last report wins), so repeating it is harmless;
   * - the listened seconds are an increment to the day. The client sends an `Idempotency-Key` with each
   *   report, so a retry is answered from the stored response and never counted twice.
   * The habit is only touched when the day crosses into a new whole minute, which is at most once a
   * minute however often the player reports.
   */
  async report(user: AuthContext, episodeId: string, input: ProgressInputDto): Promise<ListeningProgressDto> {
    const today = dayOf(new Date(), user.timezone);
    if (!isWritableDay(input.day, today)) {
      throw new AppError(
        422,
        'day_out_of_range',
        `day must be between seven days ago and tomorrow (today is ${today})`,
      );
    }
    if ((await this.listening.knownEpisodes([episodeId])).size === 0) throw notFound('Episode');

    const duration = input.durationSeconds;
    const position = duration > 0 ? Math.min(input.positionSeconds, duration) : input.positionSeconds;
    const finished = isEpisodeFinished(position, duration);
    await this.listening.saveProgress(episodeId, position, duration, finished);
    // A finished episode has no business waiting in the queue.
    if (finished) await this.listening.removeFromQueue(episodeId);

    const credited = creditedSeconds(input.listenedSeconds);
    let daySeconds: number;
    let learnHabit: LearnHabitUpdateDto | null = null;
    if (credited > 0) {
      daySeconds = await this.listening.addListened(input.day, credited);
      const minutes = listenedMinutes(daySeconds);
      if (minutes > listenedMinutes(daySeconds - credited)) {
        learnHabit = await this.feeder.feed(user, input.day, minutes);
      }
    } else {
      daySeconds = await this.listening.listenedOn(input.day);
    }

    return {
      episodeId,
      positionSeconds: position,
      durationSeconds: duration,
      completed: finished,
      day: input.day,
      daySeconds,
      learnHabit,
      progress: await this.xp.progress(),
    };
  }
}
