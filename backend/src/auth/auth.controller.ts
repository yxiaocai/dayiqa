import { Body, Controller, HttpCode, Inject, Post, Req, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import type { Request, Response } from 'express';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { AppException, Errors } from '../common/errors/app-exception';
import { AuthService, SessionResult } from './auth.service';
import { ChangePasswordDto, LoginDto, RegisterDto } from './dto/auth.dto';
import {
  AllowWhenMustChangePassword,
  AuthContext,
  CurrentAuth,
  Public,
} from './decorators/auth.decorators';
import {
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
  assertWebCsrf,
  assertWebOriginIfPresent,
  resolveClientType,
} from './client-context';
import { DAY_MS } from './token.service';
import { RegisterFailureInterceptor, RegisterThrottleGuard } from './register-throttle';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  private meta(req: Request) {
    return { ip: req.ip, userAgent: req.headers['user-agent'] };
  }

  private cookieOptions() {
    return {
      httpOnly: true,
      secure: this.cfg.cookieSecure,
      sameSite: 'strict' as const,
      path: REFRESH_COOKIE_PATH,
    };
  }

  private clearRefreshCookie(res: Response) {
    res.cookie(REFRESH_COOKIE, '', { ...this.cookieOptions(), maxAge: 0 });
  }

  /**
   * 输出会话：Web → refresh 只放 HttpOnly Cookie，响应体不含 refreshToken；
   * 小程序 → 不设 Cookie，refreshToken 在响应体返回。
   */
  private sendSession(res: Response, r: SessionResult) {
    const body: Record<string, unknown> = {
      user: r.user,
      accessToken: r.accessToken,
      expiresIn: r.expiresIn,
    };
    if (r.clientType === 'web') {
      res.cookie(REFRESH_COOKIE, r.refreshToken, {
        ...this.cookieOptions(),
        maxAge: this.cfg.refreshTokenTtlDays * DAY_MS,
      });
    } else {
      body.refreshToken = r.refreshToken;
    }
    return body;
  }

  @Public()
  @UseGuards(RegisterThrottleGuard)
  @UseInterceptors(RegisterFailureInterceptor)
  @Post('register')
  @HttpCode(201)
  async register(@Body() dto: RegisterDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const clientType = resolveClientType(req);
    if (clientType === 'web') assertWebOriginIfPresent(req, this.cfg);
    const r = await this.auth.register(dto, req.ip ?? 'unknown', clientType, this.meta(req));
    return this.sendSession(res, r);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const clientType = resolveClientType(req);
    if (clientType === 'web') assertWebOriginIfPresent(req, this.cfg);
    const r = await this.auth.login(dto, req.ip ?? 'unknown', clientType, this.meta(req));
    return this.sendSession(res, r);
  }

  /**
   * Web：Cookie + Origin 白名单 + X-Requested-With: fetch（缺一 403 CSRF_REJECTED），请求体里不得带 refreshToken；
   * 小程序（X-Client-Type: miniprogram）：只认请求体 refreshToken，不读 Cookie。两种模式不可混用。
   */
  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Body() body: Record<string, unknown> | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clientType = resolveClientType(req);
    let token: string | undefined;
    if (clientType === 'web') {
      assertWebCsrf(req, this.cfg);
      // Web 模式请求体带 refreshToken：拒绝（防被诱骗成跨模式）
      if (body && body.refreshToken !== undefined) throw Errors.invalidRefresh();
      token = req.cookies?.[REFRESH_COOKIE];
    } else {
      token = typeof body?.refreshToken === 'string' ? body.refreshToken : undefined;
    }
    try {
      const r = await this.auth.refresh(token, clientType, this.meta(req));
      return this.sendSession(res, r);
    } catch (e) {
      // Web 端 refresh 无效时顺手清掉失效 Cookie
      if (clientType === 'web' && e instanceof AppException && e.code === 'INVALID_REFRESH_TOKEN') {
        this.clearRefreshCookie(res);
      }
      throw e;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(
    @Body() body: Record<string, unknown> | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clientType = resolveClientType(req);
    let token: string | undefined;
    if (clientType === 'web') {
      assertWebCsrf(req, this.cfg);
      if (body && body.refreshToken !== undefined) throw Errors.invalidRefresh();
      token = req.cookies?.[REFRESH_COOKIE];
      this.clearRefreshCookie(res);
    } else {
      token = typeof body?.refreshToken === 'string' ? body.refreshToken : undefined;
    }
    await this.auth.logout(token, clientType);
  }

  @AllowWhenMustChangePassword()
  @Post('change-password')
  @HttpCode(200)
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @CurrentAuth() auth: AuthContext,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const r = await this.auth.changePassword(
      auth.user,
      auth.sid,
      dto,
      resolveClientType(req),
      this.meta(req),
    );
    return this.sendSession(res, r);
  }

  /** 3.6 预留：微信登录，MVP 返回 501 */
  @Public()
  @Post('wechat')
  wechat() {
    throw Errors.notImplemented('微信登录暂未开放');
  }
}
