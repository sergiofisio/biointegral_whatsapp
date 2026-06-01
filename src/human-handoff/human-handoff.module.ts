import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HumanHandoffEntity } from '../database/entities';
import { HumanHandoffService } from './human-handoff.service';

@Module({
  imports: [TypeOrmModule.forFeature([HumanHandoffEntity])],
  providers: [HumanHandoffService],
  exports: [HumanHandoffService],
})
export class HumanHandoffModule {}
