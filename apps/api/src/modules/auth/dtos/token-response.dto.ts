export interface TokenResponseDto {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface MfaRequiredResponseDto {
  requiresMfa: true;
  mfaToken: string;
}

export type LoginResponseDto = TokenResponseDto | MfaRequiredResponseDto;
