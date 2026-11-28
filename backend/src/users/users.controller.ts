import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { AllowWhenMustChangePassword, AuthContext, CurrentAuth } from '../auth/decorators/auth.decorators';
import { UpdateMeDto } from './dto/user.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /** 4.1 当前用户（强制改密期间也可调用，供前端判断是否需进入改密页） */
  @AllowWhenMustChangePassword()
  @Get('me')
  me(@CurrentAuth() auth: AuthContext) {
    return this.users.present(auth.user);
  }

  /** 4.2 更新资料。不能改 role / email。 */
  @Patch('me')
  updateMe(@Body() dto: UpdateMeDto, @CurrentAuth() auth: AuthContext) {
    return this.users.updateMe(auth.user, dto);
  }

  /** 4.4 他人公开资料 */
  @Get(':id')
  profile(@Param('id') id: string) {
    return this.users.publicProfile(id);
  }
}
