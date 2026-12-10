import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RecruiterProfile, RecruiterProfileDocument } from './schemas/recruiter-profile.schema.js';
import { PlacementDrive, PlacementDriveDocument } from '../drives/schemas/placement-drive.schema.js';
import { DriveRequest, DriveRequestDocument } from '../drive-requests/schemas/drive-request.schema.js';

@Injectable()
export class RecruiterCompanyService {
  constructor(
    @InjectModel(RecruiterProfile.name) private profiles: Model<RecruiterProfileDocument>,
    @InjectModel(PlacementDrive.name) private drivesModel: Model<PlacementDriveDocument>,
    @InjectModel(DriveRequest.name) private requests: Model<DriveRequestDocument>,
  ) {}

  async profile(recruiterId: string): Promise<any> {
    const profile = await this.profiles.findOne({ recruiterId, status: 'APPROVED' }).populate('companyId', 'name website location industry status').lean().exec();
    if (!profile) throw new ForbiddenException('An approved recruiter profile is required');
    return { ...profile, company: profile.companyId, companyId: String((profile.companyId as any)?._id ?? profile.companyId), recruiterId: String(profile.recruiterId) };
  }

  async drives(recruiterId: string): Promise<any> {
    const profile = await this.profiles.findOne({ recruiterId, status: 'APPROVED' }).select('companyId').lean().exec();
    if (!profile) throw new ForbiddenException('An approved recruiter profile is required');
    const [drives, requests] = await Promise.all([
      this.drivesModel.find({ companyId: profile.companyId }).sort({ createdAt: -1 }).lean().exec(),
      this.requests.find({ companyId: profile.companyId }).sort({ createdAt: -1 }).lean().exec(),
    ]);
    return { drives, requests };
  }
}
