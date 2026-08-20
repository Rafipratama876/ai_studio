import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { MATERIAL_THICKNESS_OPTIONS } from '../common/material-thickness';

export class CreateDesignDto {
  @IsString()
  name: string;

  // Omit for the original Channel Letters flow (unchanged: creates a
  // SignSpec row). Pass a ProductType.slug to create a design on the
  // generic catalog engine instead (see DesignsService.create).
  @IsOptional()
  @IsString()
  productTypeSlug?: string;
}

export class UpdateReferenceImagesDto {
  // { [slotKey]: "/static/..." }, keyed by the design's ProductType.referenceImageSlots.
  @IsObject()
  referenceImages: Record<string, string>;

  @IsNumber()
  positionX: number;

  @IsNumber()
  positionY: number;

  @IsNumber()
  @Min(0.01)
  scale: number;

  @IsOptional()
  @IsNumber()
  rotation?: number;

  @IsNumber()
  widthInches: number;

  @IsNumber()
  heightInches: number;

  // Zoning/permit ceiling on sign area (sq ft) -- optional, shown as "Not
  // provided" on the proof when unset.
  @IsOptional()
  @IsNumber()
  maxSignAreaAllowed?: number;
}

export class UpdateProductSpecDto {
  @IsObject()
  specJson: Record<string, unknown>;
}

export class UpdateLogoDto {
  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsString()
  logoText?: string;
}

export class UpdateWallPositionDto {
  @IsOptional()
  @IsString()
  wallPresetId?: string;

  @IsOptional()
  @IsString()
  customWallImageUrl?: string;

  @IsNumber()
  positionX: number;

  @IsNumber()
  positionY: number;

  @IsNumber()
  @Min(0.01)
  scale: number;

  @IsOptional()
  @IsNumber()
  rotation?: number;

  @IsNumber()
  widthInches: number;

  @IsNumber()
  heightInches: number;

  // Zoning/permit ceiling on sign area (sq ft) -- optional, shown as "Not
  // provided" on the proof when unset.
  @IsOptional()
  @IsNumber()
  maxSignAreaAllowed?: number;
}

const CHANNEL_LETTER_TYPES = ['Faux Neon', 'Standard Illuminated', 'Reverse Halo', 'Non-Illuminated'];
// Mirrors the shared "backer"/"installation_method" ontologies' names (see
// prisma/seed.ts) -- kept as plain static lists here rather than a live DB
// lookup, so Channel Letters' validation stays synchronous and decoupled
// from the generic engine. Update both places together if an ontology
// changes.
const INSTALLATION_METHODS = ['Flush Mounted', 'Direct Mounted with Spacers', 'Raceway', 'Wireway', 'Custom'];
const BACKER_PANEL_OPTIONS = ['No Backer', 'Straight Flat', 'Straight Pan', 'Contour Flat', 'Custom'];
const FACE_COLOR_TREATMENTS = ['Per Logo', 'Color Acrylic', 'Day/Night Vinyl', 'Painted Aluminum', 'Custom'];
const RETURN_DEPTHS = ['3"', '4"', '5"', 'Custom'];

export class UpdateSignSpecDto {
  @IsOptional()
  @IsIn(CHANNEL_LETTER_TYPES)
  channelLetterType?: string;

  @IsOptional()
  @IsString()
  faceColor?: string;

  @IsOptional()
  @IsIn(FACE_COLOR_TREATMENTS)
  faceColorTreatment?: string;

  // Required (enforced in DesignsService.updateSpec) only when
  // faceColorTreatment is "Custom".
  @IsOptional()
  @IsString()
  faceColorTreatmentCustomDetail?: string;

  @IsOptional()
  @IsString()
  trimCapColor?: string;

  @IsOptional()
  @IsString()
  returnColor?: string;

  @IsOptional()
  @IsIn(RETURN_DEPTHS)
  returnDepth?: string;

  // Required (enforced in DesignsService.updateSpec) only when returnDepth
  // is "Custom".
  @IsOptional()
  @IsString()
  returnDepthCustomDetail?: string;

  @IsOptional()
  @IsIn(INSTALLATION_METHODS)
  installationMethod?: string;

  // Required (enforced in DesignsService.updateSpec) only when
  // installationMethod is "Custom".
  @IsOptional()
  @IsString()
  installationMethodCustomDetail?: string;

  @IsOptional()
  @IsIn(BACKER_PANEL_OPTIONS)
  backerPanelOption?: string;

  // Required (enforced in DesignsService.updateSpec, not here -- see its
  // comment) only when backerPanelOption is "Custom".
  @IsOptional()
  @IsString()
  backerPanelCustomDetail?: string;

  @IsOptional()
  @IsString()
  backerPanelColor?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  quantity?: number;

  @IsOptional()
  @IsBoolean()
  showSizesOnProof?: boolean;

  // No "Custom" option and no companion detail field for this one -- the
  // source ontology is just these two fixed choices (see
  // common/material-thickness.ts).
  @IsOptional()
  @IsIn(MATERIAL_THICKNESS_OPTIONS)
  materialsThicknessOption?: string;
}
