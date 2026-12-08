import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  it('looks up active accounts by normalized username', async () => {
    const userQuery = { select: jest.fn().mockResolvedValue(null) };
    const users = { findOne: jest.fn().mockReturnValue(userQuery) };
    const service = new AuthService(users as never, {} as never, {} as never);

    await expect(service.login('  Event.Admin  ', 'password123'))
      .rejects.toBeInstanceOf(UnauthorizedException);

    expect(users.findOne).toHaveBeenCalledWith({
      username: 'event.admin',
      isActive: true,
    });
    expect(userQuery.select).toHaveBeenCalledWith('+passwordHash');
  });
});
