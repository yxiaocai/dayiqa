import { Controller, Get } from '@nestjs/common';
import { toUserView } from '../auth/user-view';
import { AllowWhenMustChangePassword, AuthContext, CurrentAuth } from '../auth/decorators/auth.decorators';

@Controller('users')
export class UsersController {
  /** 4.1 当前用户（强制改密期间也可调用，供前端判断是否需进入改密页） */
  @AllowWhenMustChangePassword()
  @Get('me')
  me(@CurrentAuth() auth: AuthContext) {
    return toUserView(auth.user);
  }
}
