import mongoose from 'mongoose';
import { config } from 'dotenv';
import { resolve } from 'path';
import { normalizeSkillKey, TAXONOMY_ROLES } from '../../skills/skill-normalization.js';
import { ROLE_TAXONOMIES, TAXONOMY_CLUSTERS, TAXONOMY_SKILLS } from '../../skills/taxonomy-catalog.js';

config({ path: resolve(process.cwd(), '../../.env') });
config({ path: resolve(process.cwd(), '.env') });

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/placecampus';
const skillSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  normalizedName: { type: String, required: true, unique: true },
  description: String,
  clusterId: { type: mongoose.Schema.Types.ObjectId, ref: 'SkillCluster' },
  active: { type: Boolean, default: true },
  synonyms: { type: [String], default: [] },
}, { timestamps: true });
const clusterSchema = new mongoose.Schema({ name: { type: String, required: true, unique: true }, description: String }, { timestamps: true });
const mappingSchema = new mongoose.Schema({
  roleName: { type: String, required: true },
  skillId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Skill' },
  recommendedLevel: { type: Number, required: true, min: 1, max: 5 },
  importance: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], default: 'MEDIUM' },
  active: { type: Boolean, default: true },
}, { timestamps: true });
mappingSchema.index({ roleName: 1, skillId: 1 }, { unique: true });

const Skill = mongoose.models.Skill ?? mongoose.model('Skill', skillSchema);
const SkillCluster = mongoose.models.SkillCluster ?? mongoose.model('SkillCluster', clusterSchema);
const SkillRoleMapping = mongoose.models.SkillRoleMapping ?? mongoose.model('SkillRoleMapping', mappingSchema);

async function seed() {
  await mongoose.connect(MONGODB_URI);
  try {
    // Migrate old lossy keys (notably C++ -> c) before adding canonical C.
    const existing = await Skill.find().select('_id name normalizedName').lean().exec() as any[];
    for (const skill of existing) {
      const normalizedName = normalizeSkillKey(skill.name);
      if (skill.normalizedName !== normalizedName) {
        await Skill.updateOne({ _id: skill._id }, { $set: { normalizedName } }).exec();
      }
    }

    const clusterIds = new Map<string, mongoose.Types.ObjectId>();
    for (const cluster of TAXONOMY_CLUSTERS) {
      const result = await SkillCluster.findOneAndUpdate(
        { name: { $regex: `^${cluster.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } },
        { $set: cluster }, { upsert: true, new: true, setDefaultsOnInsert: true },
      ).exec();
      clusterIds.set(cluster.name, result._id);
    }

    const skillIds = new Map<string, mongoose.Types.ObjectId>();
    for (const data of TAXONOMY_SKILLS) {
      const skill = await Skill.findOneAndUpdate(
        { name: data.name },
        { $set: { name: data.name, normalizedName: normalizeSkillKey(data.name), clusterId: clusterIds.get(data.cluster), synonyms: data.synonyms ?? [], active: true } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ).exec();
      skillIds.set(data.name, skill._id);
    }

    // The former combined entry represented two independent competencies. Keep
    // its references for historical profiles while removing it from selection.
    await Skill.updateOne({ name: 'HTML/CSS' }, { $set: { active: false } }).exec();

    let mappingCount = 0;
    for (const roleName of TAXONOMY_ROLES) {
      for (const item of ROLE_TAXONOMIES[roleName]) {
        const skillId = skillIds.get(item.skill);
        if (!skillId) throw new Error(`Role taxonomy references unseeded skill: ${item.skill}`);
        await SkillRoleMapping.updateOne(
          { roleName, skillId },
          { $set: { recommendedLevel: item.level, importance: item.importance, active: true } },
          { upsert: true },
        ).exec();
        mappingCount++;
      }
    }
    const activeSkills = await Skill.find({ active: true }).select('_id name synonyms').lean().exec() as any[];
    const keyOwners = new Map<string, string>();
    for (const skill of activeSkills) {
      for (const value of [skill.name, ...(skill.synonyms ?? [])]) {
        const key = normalizeSkillKey(value);
        const owner = keyOwners.get(key);
        if (owner && owner !== String(skill._id)) throw new Error(`Canonical name or alias collision for "${value}".`);
        keyOwners.set(key, String(skill._id));
      }
    }
    const mappingsByRole = Object.fromEntries(await Promise.all(TAXONOMY_ROLES.map(async (roleName) => [
      roleName,
      await SkillRoleMapping.countDocuments({ roleName, active: true }).exec(),
    ])));
    for (const roleName of TAXONOMY_ROLES) {
      if (mappingsByRole[roleName] < ROLE_TAXONOMIES[roleName].length) throw new Error(`Incomplete role mapping seed for ${roleName}.`);
    }
    console.log(`Skills taxonomy synchronized and validated: ${skillIds.size} role-ready skills, ${TAXONOMY_CLUSTERS.length} clusters, ${mappingCount} role mappings across ${TAXONOMY_ROLES.length} target roles.`);
  } finally {
    await mongoose.disconnect();
  }
}

seed().catch((error) => { console.error('Skills taxonomy seed failed:', error); process.exitCode = 1; });
