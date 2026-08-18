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
}

const CHANNEL_LETTER_TYPES = ['Faux Neon', 'Standard Illuminated', 'Reverse Halo', 'Non-Illuminated'];
const INSTALLATION_METHODS = ['Flush Mounted', 'Raceway Mounted', 'Stand-Off Mounted'];
const BACKER_PANEL_OPTIONS = ['No Backer', 'Straight Flat', 'Shaped to Letters'];

export class UpdateSignSpecDto {
  @IsOptional()
  @IsIn(CHANNEL_LETTER_TYPES)
  channelLetterType?: string;

  @IsOptional()
  @IsString()
  faceColor?: string;

  @IsOptional()
  @IsString()
  faceColorTreatment?: string;

  @IsOptional()
  @IsString()
  trimCapColor?: string;

  @IsOptional()
  @IsString()
  returnColor?: string;

  @IsOptional()
  @IsString()
  returnDepth?: string;

  @IsOptional()
  @IsIn(INSTALLATION_METHODS)
  installationMethod?: string;

  @IsOptional()
  @IsIn(BACKER_PANEL_OPTIONS)
  backerPanelOption?: string;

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

  @IsOptional()
  @IsBoolean()
  materialsThicknessShown?: boolean;
}
